.PHONY: dev build lint test test-integration seo-validate db-seed clean docker-up docker-down

dev:
	npm run dev

build:
	npm run build

lint:
	npm run lint

test:
	npm test

test-integration:
	npm run test:integration

seo-validate:
	npm run seo:validate

db-seed:
	npm run db:seed

clean:
	npm run clean

docker-up:
	docker compose up --build

docker-down:
	docker compose down
