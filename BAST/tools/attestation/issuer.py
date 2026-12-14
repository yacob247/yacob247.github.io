from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import os
import secrets
import sqlite3
import time
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from bast_core.paths import data_root

SCHEME = "BAST-RSA-FDH-BLIND-SHA256-EXPERIMENTAL-v1"

def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")

def _canonical(value: dict) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")

def _key_id(audience: str, scope: str) -> str:
    return hashlib.sha256((audience + "\n" + scope).encode("utf-8")).hexdigest()[:24]

def _key_dir(audience: str, scope: str) -> Path:
    return data_root() / "attestation" / _key_id(audience, scope)

def _private_key(path: Path):
    password = os.environ.get("BAST_ATTEST_KEY_PASSWORD")
    if not password:
        raise ValueError("Set BAST_ATTEST_KEY_PASSWORD to decrypt the issuer private key.")
    key = serialization.load_pem_private_key(path.read_bytes(), password=password.encode("utf-8"))
    if not isinstance(key, rsa.RSAPrivateKey):
        raise ValueError("Issuer key is not RSA.")
    return key

def _public_key(path: Path):
    key = serialization.load_pem_public_key(path.read_bytes())
    if not isinstance(key, rsa.RSAPublicKey):
        raise ValueError("Public key is not RSA.")
    return key

def _hash_to_group(message: bytes, modulus: int) -> int:
    size = (modulus.bit_length() + 7) // 8
    counter = 0
    while True:
        material = bytearray()
        block = 0
        while len(material) < size:
            material.extend(hashlib.sha256(
                b"BAST-RSA-FDH-v1\0" + counter.to_bytes(8, "big") +
                block.to_bytes(4, "big") + message
            ).digest())
            block += 1
        candidate = int.from_bytes(material[:size], "big")
        counter += 1
        if 2 <= candidate < modulus and math.gcd(candidate, modulus) == 1:
            return candidate

def generate_keypair(audience: str, scope: str) -> dict:
    if not audience.startswith(("http://", "https://")):
        raise ValueError("Audience must be an HTTP(S) relying-party origin or identifier.")
    password = os.environ.get("BAST_ATTEST_KEY_PASSWORD")
    if not password or len(password) < 12:
        raise ValueError("Set BAST_ATTEST_KEY_PASSWORD to a password of at least 12 characters before key generation.")
    folder = _key_dir(audience, scope)
    folder.mkdir(parents=True, exist_ok=True)
    private_path, public_path = folder / "issuer-private.pem", folder / "issuer-public.pem"
    if private_path.exists() or public_path.exists():
        raise FileExistsError("A keypair already exists for this audience and scope. Back it up; do not overwrite it.")
    key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    private_bytes = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
        serialization.BestAvailableEncryption(password.encode("utf-8"))
    )
    public_bytes = key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    private_path.write_bytes(private_bytes)
    public_path.write_bytes(public_bytes)
    try:
        os.chmod(private_path, 0o600)
    except OSError:
        pass
    return {"key_id":_key_id(audience,scope),"audience":audience,"scope":scope,
            "private_key":str(private_path),"public_key":str(public_path)}

def create_challenge(audience: str, ttl_seconds: int = 300) -> dict:
    if not 30 <= ttl_seconds <= 1800:
        raise ValueError("Challenge lifetime must be between 30 and 1800 seconds.")
    return {"scheme":SCHEME,"audience":audience,"nonce":secrets.token_urlsafe(32),
            "issued_at":int(time.time()),"expires_at":int(time.time())+ttl_seconds}

def prepare_blind_request(challenge: dict, scope: str, state_path: str) -> dict:
    if challenge.get("scheme") != SCHEME or int(challenge.get("expires_at",0)) < int(time.time()):
        raise ValueError("Challenge is expired or uses an unsupported scheme.")
    audience = str(challenge["audience"])
    payload = {
        "scheme":SCHEME, "audience":audience, "scope":scope,
        "nonce":str(challenge["nonce"]), "serial":secrets.token_urlsafe(32),
        "issued_at":int(time.time()), "expires_at":min(int(challenge["expires_at"]),int(time.time())+300)
    }
    folder = _key_dir(audience, scope)
    public_path = folder / "issuer-public.pem"
    if not public_path.exists():
        raise FileNotFoundError(f"No issuer public key available for audience/scope. Expected: {public_path}")
    public = _public_key(public_path).public_numbers()
    n,e = public.n,public.e
    message = _canonical(payload)
    hashed = _hash_to_group(message,n)
    while True:
        r = secrets.randbelow(n-3)+2
        if math.gcd(r,n)==1:
            break
    blinded = (hashed * pow(r,e,n)) % n
    state = {"payload":payload,"blinding_factor":hex(r),"message":_b64(message),
             "key_id":_key_id(audience,scope),"public_key":str(public_path)}
    state_file=Path(state_path).expanduser()
    state_file.parent.mkdir(parents=True,exist_ok=True)
    state_file.write_text(json.dumps(state,indent=2),encoding="utf-8")
    try: os.chmod(state_file,0o600)
    except OSError: pass
    return {"scheme":SCHEME,"audience":audience,"scope":scope,"key_id":state["key_id"],"blinded":hex(blinded)}

def blind_sign_request(request: dict, audience: str, scope: str) -> dict:
    key_id=_key_id(audience,scope)
    if request.get("scheme")!=SCHEME or request.get("key_id")!=key_id:
        raise ValueError("Blind request scheme or key identifier does not match this issuer key.")
    key=_private_key(_key_dir(audience,scope)/"issuer-private.pem")
    n=key.private_numbers().public_numbers.n
    blinded=int(str(request.get("blinded","")),16)
    if not 1 < blinded < n or math.gcd(blinded,n)!=1:
        raise ValueError("Invalid blinded message representative.")
    signature=pow(blinded,key.private_numbers().d,n)
    return {"scheme":SCHEME,"key_id":key_id,"blinded_signature":hex(signature)}

def unblind_response(state_path: str, response: dict, output_path: str) -> dict:
    state_file=Path(state_path).expanduser()
    state=json.loads(state_file.read_text(encoding="utf-8"))
    if response.get("scheme")!=SCHEME or response.get("key_id")!=state.get("key_id"):
        raise ValueError("Issuer response does not match this client state.")
    public=_public_key(Path(state["public_key"]))
    numbers=public.public_numbers()
    blinded_signature=int(str(response["blinded_signature"]),16)
    r=int(state["blinding_factor"],16)
    signature=(blinded_signature*pow(r,-1,numbers.n))%numbers.n
    payload=state["payload"]
    message=_canonical(payload)
    hashed=_hash_to_group(message,numbers.n)
    if pow(signature,numbers.e,numbers.n)!=hashed:
        raise ValueError("Unblinded signature verification failed.")
    token={"scheme":SCHEME,"key_id":state["key_id"],"payload":payload,"signature":hex(signature)}
    target=Path(output_path).expanduser()
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(token,indent=2),encoding="utf-8")
    return {"token_file":str(target),"audience":payload["audience"],"scope":payload["scope"],"expires_at":payload["expires_at"]}

def verify_token(token_path: str, challenge_path: str, database: str | None = None) -> dict:
    token=json.loads(Path(token_path).expanduser().read_text(encoding="utf-8"))
    challenge=json.loads(Path(challenge_path).expanduser().read_text(encoding="utf-8"))
    payload=token.get("payload") or {}
    audience=str(challenge.get("audience",""))
    if token.get("scheme")!=SCHEME or payload.get("scheme")!=SCHEME:
        raise ValueError("Unsupported attestation format.")
    if payload.get("audience")!=audience or payload.get("nonce")!=challenge.get("nonce"):
        raise ValueError("Audience or challenge nonce mismatch.")
    now=int(time.time())
    if int(payload.get("expires_at",0))<now or int(challenge.get("expires_at",0))<now:
        raise ValueError("Attestation token or challenge has expired.")
    if payload.get("serial") is None or int(payload.get("issued_at",0))>now+30:
        raise ValueError("Invalid token serial or issue time.")
    folder=_key_dir(audience,str(payload.get("scope","")))
    public_path=folder/"issuer-public.pem"
    public=_public_key(public_path).public_numbers()
    if token.get("key_id")!=_key_id(audience,str(payload.get("scope",""))):
        raise ValueError("Token key identifier is incorrect.")
    message=_canonical(payload)
    signature=int(str(token.get("signature","")),16)
    hashed=_hash_to_group(message,public.n)
    if not 1<signature<public.n or pow(signature,public.e,public.n)!=hashed:
        raise ValueError("Blind signature is invalid.")
    db_path=Path(database).expanduser() if database else data_root()/"attestation"/"spent.sqlite3"
    db_path.parent.mkdir(parents=True,exist_ok=True)
    with sqlite3.connect(db_path) as db:
        db.execute("CREATE TABLE IF NOT EXISTS spent(serial TEXT PRIMARY KEY, audience TEXT NOT NULL, spent_at INTEGER NOT NULL)")
        try:
            db.execute("INSERT INTO spent(serial,audience,spent_at) VALUES(?,?,?)",
                       (payload["serial"],audience,now))
        except sqlite3.IntegrityError:
            raise ValueError("This one-use token has already been redeemed.")
    return {"valid":True,"audience":audience,"scope":payload["scope"],"one_use":True,
            "issuer_cannot_link_blinded_request_to_token":True,
            "note":"Blind issuance hides the final token serial from the signer. The issuer's real-world meaning for the scope still depends on its own eligibility checks."}

def build_parser():
    parser=argparse.ArgumentParser(prog="bast attest",description="Blind-signed one-use attestation prototype.")
    sub=parser.add_subparsers(dest="action",required=True)
    key=sub.add_parser("keygen");key.add_argument("--audience",required=True);key.add_argument("--scope",default="access")
    challenge=sub.add_parser("challenge");challenge.add_argument("--audience",required=True);challenge.add_argument("--ttl",type=int,default=300);challenge.add_argument("--out",required=True)
    prepare=sub.add_parser("prepare");prepare.add_argument("--challenge",required=True);prepare.add_argument("--scope",default="access");prepare.add_argument("--state",required=True);prepare.add_argument("--request-out",required=True)
    sign=sub.add_parser("blind-sign");sign.add_argument("--audience",required=True);sign.add_argument("--scope",default="access");sign.add_argument("--request",required=True);sign.add_argument("--out",required=True)
    unblind=sub.add_parser("unblind");unblind.add_argument("--state",required=True);unblind.add_argument("--response",required=True);unblind.add_argument("--out",required=True)
    verify=sub.add_parser("verify");verify.add_argument("--token",required=True);verify.add_argument("--challenge",required=True);verify.add_argument("--db")
    return parser

def main(argv=None):
    args=build_parser().parse_args(argv)
    if args.action=="keygen": result=generate_keypair(args.audience,args.scope)
    elif args.action=="challenge":
        result=create_challenge(args.audience,args.ttl);Path(args.out).expanduser().write_text(json.dumps(result,indent=2),encoding="utf-8")
        result={"challenge_file":args.out,"audience":args.audience,"expires_at":result["expires_at"]}
    elif args.action=="prepare":
        challenge=json.loads(Path(args.challenge).expanduser().read_text(encoding="utf-8"))
        request=prepare_blind_request(challenge,args.scope,args.state)
        Path(args.request_out).expanduser().write_text(json.dumps(request,indent=2),encoding="utf-8");result={"request_file":args.request_out,"state_file":args.state,"key_id":request["key_id"]}
    elif args.action=="blind-sign":
        request=json.loads(Path(args.request).expanduser().read_text(encoding="utf-8"))
        response=blind_sign_request(request,args.audience,args.scope)
        Path(args.out).expanduser().write_text(json.dumps(response,indent=2),encoding="utf-8");result={"response_file":args.out,"key_id":response["key_id"]}
    elif args.action=="unblind":
        response=json.loads(Path(args.response).expanduser().read_text(encoding="utf-8"))
        result=unblind_response(args.state,response,args.out)
    else:
        result=verify_token(args.token,args.challenge,args.db)
    print(json.dumps(result,indent=2,ensure_ascii=False))
