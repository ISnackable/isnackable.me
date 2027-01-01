export const redisHost = "redis-fixture.example.test";

export const redisToken = "fixture-only-redis-token";

// Serve the Upstash HTTP commands used by both Vitest and the local Worker.
export function createRedisFixture(values = new Map()) {
  /** @type {unknown[][]} */
  const commands = [];
  const expirations = new Map();

  function redisValue(key) {
    const expiresAt = expirations.get(key);

    if (expiresAt !== undefined && expiresAt <= Date.now()) {
      expirations.delete(key);
      values.delete(key);
    }

    return values.get(key) ?? null;
  }

  function setRedisValue(key, value, seconds) {
    values.set(key, value);

    if (seconds === undefined) {
      expirations.delete(key);
    } else {
      expirations.set(key, Date.now() + Number(seconds) * 1000);
    }
  }

  function redisCommand([command, ...args]) {
    commands.push([command, ...args]);

    switch (command.toLowerCase()) {
      case "ping":
        return "PONG";
      case "get":
        return redisValue(args[0]);
      case "set": {
        const [key, value, ...options] = args;

        if (options.includes("nx") && redisValue(key) !== null) {
          return null;
        }

        const expiry = options.indexOf("ex");

        setRedisValue(key, value, expiry < 0 ? undefined : options[expiry + 1]);

        return "OK";
      }
      case "eval": {
        const [, , key, previous, replacement, seconds] = args;
        const current = redisValue(key);

        if (seconds === undefined && current !== previous) {
          return 0;
        }

        if (
          seconds !== undefined &&
          current !== null &&
          JSON.parse(current).freshUntil !== Number(previous)
        ) {
          return 0;
        }

        setRedisValue(key, replacement, seconds);

        return 1;
      }
      default:
        throw new Error(`Unexpected fixture Redis command: ${command}`);
    }
  }

  function redisResponse(command, headers) {
    const result = redisCommand(command);

    return {
      result:
        typeof result === "string" && headers.get("upstash-encoding") === "base64"
          ? Buffer.from(result).toString("base64")
          : result,
    };
  }

  async function handle(request) {
    const { headers } = request;
    const url = new URL(request.url);

    if (headers.get("authorization") !== `Bearer ${redisToken}`) {
      return Response.json({ error: "Invalid Redis token" }, { status: 401 });
    }

    const body = await request.json();

    return Response.json(
      url.pathname.endsWith("/pipeline")
        ? body.map((command) => redisResponse(command, headers))
        : redisResponse(body, headers),
    );
  }

  return { commands, handle };
}
