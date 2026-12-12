# security policy

MIDS is experimental software. Do not use it for emergency, safety critical,
government, or military communications. It is not certified for government or
military use.

## reporting a vulnerability

Please report suspected vulnerabilities privately through the repository host's
security advisory form:
<https://github.com/jagath-sajjan/MIDS.NET/security/advisories/new>.
The monitored security contact is also listed in
[security.txt](https://mids.jagath.work/.well-known/security.txt).

Include the affected version, a concise description, impact, and safe reproduction
steps. Do not include live net links, secrets, plaintext messages, or personal
data. Do not publish a vulnerability before maintainers have had a reasonable
opportunity to investigate and coordinate a fix.

There is no bug bounty or guaranteed response time. Please do not probe systems,
accounts, or networks that you do not own or have explicit permission to test.

## security boundaries

Message content is encrypted in the browser before broadcast, but room identifiers,
presence, timing, and network information may be visible to the configured
realtime provider. Endpoints and recipients may copy content. Encryption does not
protect compromised devices, malicious browser extensions, or misuse of a shared
net link. See the [terms](/terms) and [privacy notice](/privacy).

Only the latest published version is supported for security fixes. Report suspected
issues affecting older versions as well, but upgrade before evaluating a proposed
fix.
