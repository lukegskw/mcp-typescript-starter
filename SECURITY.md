# Security policy

## Reporting a vulnerability

Report vulnerabilities privately through GitHub Security Advisories for this
repository. Do not open a public issue containing secrets, private MCP inputs,
HTTP authorization headers, internal hostnames, or logs with sensitive data.

Include a minimal reproduction, the affected release or image digest, deployment
architecture, and expected security impact. Replace private values with synthetic
fixtures before attaching diagnostics.

## Deployment boundary

The Streamable HTTP endpoint does not authenticate clients. It must be reachable
only through loopback, a trusted LAN, a VPN, a private container network, or an
authenticated reverse proxy. Do not expose port `3000` directly to the public
internet.

Host and Origin validation reduce DNS rebinding risk but do not authenticate a
caller. `MCP_ALLOWED_HOSTS` must contain only hostnames that legitimate clients use.

The supported container runs as UID/GID `10001`, drops Linux capabilities, supports
a read-only root filesystem, and requires no persistent volume. These controls reduce
impact but do not replace authentication, authorization, or network isolation.
