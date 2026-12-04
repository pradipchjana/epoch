"""Transfer the kernel lock to the Node writer. The OS releases it on exit."""
import datetime
import fcntl
import json
import os
import socket
import sys
import uuid

def main():
    path, executable, *args = sys.argv[1:]
    fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print(json.dumps({"protocolVersion": 1, "status": "error", "issues": [
            {"code": "LOCK_CONFLICT", "message": "Another command holds the project lock. Retry after it finishes."}]}))
        return 6
    os.ftruncate(fd, 0)
    metadata = dict(schemaVersion=1, pid=os.getpid(), host=socket.gethostname(),
                    startedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(), nonce=str(uuid.uuid4()))
    os.write(fd, json.dumps(metadata).encode())
    os.set_inheritable(fd, True)
    os.environ["EPOCH_LOCK_FD"] = str(fd)
    os.execv(executable, [executable, *args])

if __name__ == "__main__":
    sys.exit(main())
