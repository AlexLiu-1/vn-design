# Security Policy

## Reporting a vulnerability

Please report security issues privately through GitHub's
**Report a vulnerability** button (private vulnerability reporting) on this
repository. Do not open a public issue for security problems.

Include what you found, how to reproduce it, and the version or commit you
tested. We will acknowledge the report and keep you informed about the fix.

## Scope

vn-design is a local command-line tool and a set of agent skills. Of particular
interest:

- anything that makes the CLI read or write outside the paths it was given,
- anything that leaks private ids, signed URLs or tokens into a public style pack,
- anything that makes a skill spend credits or upload user media without asking.

Issues in VN Desktop, its MCP server or CawCut are out of scope here; report
them to the vendor.
