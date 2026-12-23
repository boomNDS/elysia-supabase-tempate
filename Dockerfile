FROM oven/bun:1.4.2 AS base
WORKDIR /app
COPY package.json bun.lock ./

FROM base AS build
RUN bun install --frozen-lockfile
COPY prisma.config.ts ./
COPY prisma ./prisma
RUN DATABASE_URL=postgresql://localhost/build bun run prisma:generate

FROM base
RUN bun install --production --frozen-lockfile
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY tsconfig.json ./
COPY src ./src
USER bun
EXPOSE 3000
ENV PORT=3000
CMD ["bun", "run", "src/index.ts"]
