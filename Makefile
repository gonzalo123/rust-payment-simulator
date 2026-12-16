-include .env
PORT ?= 8080
export PORT
export BASE_URL ?= http://127.0.0.1:$(PORT)

.PHONY: up local down check test e2e observe stack-config
up:
	docker compose up --build -d --wait

local:
	./scripts/build-local.sh
	docker compose up --no-build -d --wait

down:
	docker compose down

check:
	cd back && cargo fmt --check && cargo clippy --locked --all-targets -- -D warnings
	cd front && npm ci && npm run build
	$(MAKE) stack-config

test:
	cd back && cargo test --locked
	@if [ -n "$$TEST_DATABASE_URL" ]; then cd back && cargo test --locked -- --ignored; fi

e2e:
	cd front && npm test

observe:
	node scripts/observe.mjs

stack-config:
	API_IMAGE=pulse-api:local WEB_IMAGE=pulse-web:local docker stack config -c stack.yml >/dev/null
