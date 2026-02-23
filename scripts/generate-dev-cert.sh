#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CERT_DIR="${ROOT_DIR}/certs"
KEY_FILE="${CERT_DIR}/dev-key.pem"
CERT_FILE="${CERT_DIR}/dev-cert.pem"
OPENSSL_CONFIG="${CERT_DIR}/openssl-dev.cnf"
LAN_IP="${LAN_IP:-}"

mkdir -p "${CERT_DIR}"

if command -v mkcert >/dev/null 2>&1; then
  echo "Using mkcert to generate trusted development certificates."
  MKCERT_ARGS=("localhost" "127.0.0.1" "::1")
  if [[ -n "${LAN_IP}" ]]; then
    MKCERT_ARGS+=("${LAN_IP}")
  fi
  mkcert -cert-file "${CERT_FILE}" -key-file "${KEY_FILE}" "${MKCERT_ARGS[@]}"
  echo "Certificate generated:"
  echo "  ${CERT_FILE}"
  echo "  ${KEY_FILE}"
  exit 0
fi

echo "mkcert not found. Falling back to self-signed OpenSSL certificate."
echo "Install mkcert for better mobile trust support: https://github.com/FiloSottile/mkcert"

SAN_ENTRIES="DNS:localhost,IP:127.0.0.1,IP:::1"
if [[ -n "${LAN_IP}" ]]; then
  SAN_ENTRIES="${SAN_ENTRIES},IP:${LAN_IP}"
fi

cat > "${OPENSSL_CONFIG}" <<EOF
[req]
default_bits = 2048
prompt = no
default_md = sha256
distinguished_name = dn
x509_extensions = v3_ext

[dn]
CN = localhost

[v3_ext]
basicConstraints = CA:FALSE
subjectAltName = ${SAN_ENTRIES}
keyUsage = critical, digitalSignature, keyEncipherment, dataEncipherment
extendedKeyUsage = serverAuth
EOF

openssl req \
  -x509 \
  -nodes \
  -days 365 \
  -newkey rsa:2048 \
  -keyout "${KEY_FILE}" \
  -out "${CERT_FILE}" \
  -config "${OPENSSL_CONFIG}" \
  -extensions v3_ext

echo "Self-signed certificate generated:"
echo "  ${CERT_FILE}"
echo "  ${KEY_FILE}"
