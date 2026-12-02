# ADR-004: ESLint on TypeScript 6.0

## Status

Accepted (2 Dec 2026)

## Context

Vite's React template (create-vite, Dec 2026) now ships TypeScript 7, the Go rewrite, with oxlint as its linter. My other projects use ESLint and Prettier. typescript-eslint 8.74 supports TypeScript from 4.8.4 up to but not including 6.1, so ESLint and TypeScript 7 can't be used together yet.

## Decision

TypeScript 6.0 with ESLint, using typescript-eslint's strict rules plus the React hooks and React refresh plugins, and eslint-config-prettier so ESLint and Prettier don't fight.

## Consequences

It's the same setup as my other projects and the linter most teams use, and the strict rules catch things like non-null assertions. It gives up TypeScript 7's faster compiles, which don't matter on a repo this size, and it's about five more dev dependencies than oxlint.

Keeping the template's oxlint with TypeScript 7 was the other option. It's one dependency and the newest compiler, but it'd be the only project set up differently. This gets another look once typescript-eslint supports TypeScript 7.
