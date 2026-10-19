# Architecture rules

- Keep login throttling in the standalone NestJS auth module, not the hosted preview runtime, because this repository deploys its existing API separately.
- Protect login with atomic Redis counters plus continuously maintained bounded local counters, because Redis outages must not bypass attempt limits.
- Resolve client addresses through Express with explicitly configured trusted proxy addresses/CIDRs, because untrusted forwarded headers permit limiter bypass.