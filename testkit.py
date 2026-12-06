import hashlib
import hmac
import json
import time
from urllib.parse import urlencode

TOKEN = "123456:test-token"


def signed(uid, auth_date=None):
    fields = {"auth_date": str(int(time.time()) if auth_date is None else auth_date),
              "user": json.dumps({"id": uid, "first_name": f"Учень {uid}"}, ensure_ascii=False)}
    content = "\n".join(f"{key}={fields[key]}" for key in sorted(fields))
    secret = hmac.digest(b"WebAppData", TOKEN.encode(), "sha256")
    fields["hash"] = hmac.new(secret, content.encode(), hashlib.sha256).hexdigest()
    return urlencode(fields)
