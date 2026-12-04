import * as THREE from "./three.module.js";

let styling, renderer, scene, camera, model, caption, meshes, pose;
const allocations = [];
export async function setup(spec, width, height, textures, moduleUrl, style) {
	styling = style;
	model = spec;
	scene = new THREE.Scene();
	scene.background = new THREE.Color(spec.background);
	camera = new THREE.PerspectiveCamera(
		spec.camera.fov,
		width / height,
		0.05,
		2000,
	);
	camera.position.fromArray(spec.camera.position);
	renderer = new THREE.WebGLRenderer({
		antialias: true,
		preserveDrawingBuffer: true,
	});
	renderer.setPixelRatio(1);
	renderer.setSize(width, height);
	document.body.appendChild(renderer.domElement);
	caption = document.createElement("canvas");
	caption.width = width;
	caption.height = height;
	scene.add(new THREE.AmbientLight(0xffffff, spec.light.ambient));
	const key = new THREE.DirectionalLight(
		spec.light.color,
		spec.light.intensity,
	);
	key.position.fromArray(spec.light.position);
	scene.add(key);
	meshes = new Map([["camera", camera]]);
	const geometries = {
		box: () => new THREE.BoxGeometry(),
		sphere: () => new THREE.SphereGeometry(0.5, 48, 32),
		cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 40),
		torus: () => new THREE.TorusGeometry(0.42, 0.09, 16, 64),
		cone: () => new THREE.ConeGeometry(0.5, 1, 40),
	};
	for (const item of spec.objects) {
		const geometry = geometries[item.primitive]();
		const material = new THREE.MeshStandardMaterial({
			color: item.color,
			roughness: style.roughness ?? 0.76,
		});
		allocations.push(geometry, material);
		if (item.textureAsset) {
			material.map = await new THREE.TextureLoader().loadAsync(
				textures[item.textureAsset],
			);
			material.map.colorSpace = THREE.SRGBColorSpace;
			allocations.push(material.map);
		}
		const mesh = new THREE.Mesh(geometry, material);
		mesh.position.fromArray(item.position);
		mesh.rotation.set(...item.rotation);
		mesh.scale.fromArray(item.scale);
		meshes.set(item.id, mesh);
		scene.add(mesh);
	}
	pose = moduleUrl ? (await import(moduleUrl)).default : undefined;
	camera.lookAt(...model.camera.lookAt);
	await renderer.compileAsync(scene, camera);
	const face = new FontFace("EpochCaption", "url(/caption.woff2)", {
		weight: "700",
	});
	document.fonts.add(await face.load());
	await document.fonts.ready;
	const gl = renderer.getContext();
	const debug = gl.getExtension("WEBGL_debug_renderer_info");
	return debug
		? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
		: gl.getParameter(gl.RENDERER);
}
function set(target, property, value) {
	if (!Number.isFinite(value)) throw Error("Invalid animation value");
	const [field, axis] = property.split(".");
	meshes.get(target)[field][axis] = value;
}
export function renderAt(frame, count, phrase) {
	const t = count === 1 ? 0 : frame / (count - 1);
	for (const track of model.tracks) {
		const right = track.keys.findIndex((k) => k.at >= t);
		let value;
		if (right <= 0)
			value = track.keys[right === 0 ? 0 : track.keys.length - 1].value;
		else {
			const a = track.keys[right - 1],
				b = track.keys[right];
			let k = (t - a.at) / (b.at - a.at);
			if (track.ease === "smooth") k = k * k * (3 - 2 * k);
			value = a.value + (b.value - a.value) * k;
		}
		set(track.target, track.property, value);
	}
	if (pose) {
		const values = pose(t, model.seed);
		for (const [i, b] of model.custom.bindings.entries())
			set(b.target, b.property, values[i]);
	}
	camera.lookAt(...model.camera.lookAt);
	renderer.render(scene, camera);
	renderer.getContext().finish();
	const ctx = caption.getContext("2d");
	const { width, height } = caption;
	ctx.drawImage(renderer.domElement, 0, 0);
	if (phrase) {
		const size = Math.round(width * 0.053),
			left = width * 0.08,
			maxWidth = width * 0.77;
		ctx.font = `bold ${size}px EpochCaption`;
		const space = ctx.measureText(" ").width,
			lines = [[]];
		let lineWidth = 0;
		for (const [index, text] of phrase.words.entries()) {
			const w = ctx.measureText(text).width;
			if (w > maxWidth) throw Error("CAPTION_OUTSIDE_SAFE_AREA");
			if (lineWidth > 0 && lineWidth + space + w > maxWidth) {
				lines.push([]);
				lineWidth = 0;
			}
			lines.at(-1).push({ index, text, w });
			lineWidth += w + space;
		}
		if (lines.length > 2) throw Error("CAPTION_OUTSIDE_SAFE_AREA");
		ctx.lineJoin = "round";
		ctx.lineWidth = size * 0.13;
		ctx.strokeStyle = styling.captionColors?.outline ?? "#111827";
		for (const [i, line] of lines.entries()) {
			let x =
				left +
				(maxWidth -
					line.reduce((n, item) => n + item.w, 0) -
					space * (line.length - 1)) /
					2;
			const y = height * 0.78 - (lines.length - 1 - i) * size * 1.24;
			for (const item of line) {
				ctx.strokeText(item.text, x, y);
				ctx.fillStyle =
					item.index === phrase.active
						? (styling.captionColors?.active ?? "#ffbc69")
						: (styling.captionColors?.text ?? "#fff4dd");
				ctx.fillText(item.text, x, y);
				x += item.w + space;
			}
		}
	}
	return caption.toDataURL("image/png").split(",")[1];
}
export function dispose() {
	for (const item of allocations.splice(0)) item.dispose();
	renderer.dispose();
	renderer.domElement.remove();
	caption.remove();
	scene.clear();
}
