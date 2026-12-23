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
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s --retries=3 \
  CMD ["bun", "-e", "const r=await fetch('http://127.0.0.1:'+process.env.PORT+'/health',{signal:AbortSignal.timeout(3000)});process.exit(r.ok?0:1)"]
CMD ["bun", "src/index.ts"]
