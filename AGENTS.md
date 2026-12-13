# Repository guidance

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and checks.

- Keep package imports safe in Node. Access browser APIs lazily and release
  listeners, observers, and timers when their owning scope is disposed.
