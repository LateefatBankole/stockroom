# StockRoom

Inventory system for Greenkettle Pharmacy Group.

## Requirements

Node 22, Docker Desktop, Git

## Setup

1. Start the database and Redis from the repo root:

        docker compose up -d postgres redis

2. Start the API:

        cd api
        npm install
        Copy-Item .env.example .env
        npm run dev

   On Mac or Linux, use `cp .env.example .env` instead of Copy-Item.

3. Start the web app in a new terminal:

        cd web
        npm install
        npm run dev

## Check

- API: http://localhost:4000/api/v1/health
- App: http://localhost:5173
