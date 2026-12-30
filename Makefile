# Short names for the Web and Desktop application commands. The package.json
# scripts they call stay the source of truth; docs/development.md documents both.
.DEFAULT_GOAL := help
.PHONY: help build clean web desktop dev-web dev-desktop test test-unit test-web typecheck lint gates

PNPM ?= pnpm
ARGS ?=

help:
	@echo "make build        pnpm run build           complete repository build"
	@echo "make clean        pnpm run clean           remove build outputs and safe deleted-package residue"
	@echo "make web          pnpm run start:web       serve the built Web artifacts from source"
	@echo "make desktop      pnpm run start:desktop   launch the built Desktop artifacts"
	@echo "make dev-web      pnpm run dev:web         build, serve, and rebuild Web on source edits"
	@echo "make dev-desktop  pnpm run dev:desktop     build, then launch Desktop"
	@echo "make test          pnpm run build:native-system + vitest run   full unit suite"
	@echo "make test-unit     vitest run                 unit suite only; ARGS filters paths"
	@echo "make test-web      vitest web lane             built-client web suite"
	@echo "make typecheck     pnpm run typecheck         host and client type gates"
	@echo "make lint          pnpm run lint              contract and style gates"
	@echo "make gates         pnpm run check:ci          the CI primary gate set"
	@echo "ARGS='--no-open --port 3081' forwards options to the launched application;"
	@echo "the Web commands accept dsh web flags, the Desktop launcher accepts none."

build:
	$(PNPM) run build

clean:
	$(PNPM) run clean

web:
	$(PNPM) run start:web $(ARGS)

desktop:
	$(PNPM) run start:desktop $(ARGS)

dev-web:
	$(PNPM) run dev:web $(ARGS)

dev-desktop:
	$(PNPM) run dev:desktop $(ARGS)

test:
	$(PNPM) run test

test-unit:
	$(PNPM) exec vitest run $(ARGS)

test-web:
	$(PNPM) run test:web:built

typecheck:
	$(PNPM) run typecheck

lint:
	$(PNPM) run lint

gates:
	$(PNPM) run check:ci
