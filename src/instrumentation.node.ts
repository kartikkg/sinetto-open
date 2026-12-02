import { Agent, setGlobalDispatcher } from "undici";
import dns from "node:dns";
import { Resolver } from "node:dns/promises";

/**
 * Some ISPs (notably Reliance Jio) answer DNS for api.themoviedb.org with an
 * address of their own that hangs or resets the connection, while TMDB's real
 * CDN is reachable. When TMDB_DNS_SERVERS is set, that one hostname is resolved
 * through those servers instead of the system resolver. Everything else keeps
 * using normal DNS, and deployments that don't set the variable are unaffected.
 *
 * The provider now calls api.tmdb.org first (unaffected by this), so this only
 * helps when it falls back to api.themoviedb.org. Resolvers are tried in the
 * order given; from Jio, 8.8.8.8 returned working edges where 1.1.1.1 did not.
 */
const servers = process.env.TMDB_DNS_SERVERS?.split(",")
  .map((s) => s.trim())
  .filter(Boolean);

if (servers?.length) {
  const OVERRIDDEN = new Set(["api.themoviedb.org"]);
  const resolver = new Resolver();
  resolver.setServers(servers);

  type LookupCallback = (
    err: NodeJS.ErrnoException | null,
    address: string | Array<{ address: string; family: number }>,
    family?: number
  ) => void;

  const lookup = (hostname: string, options: { all?: boolean }, callback: LookupCallback) => {
    // dns.lookup already answers in whichever shape `options.all` asks for.
    const fallback = () => dns.lookup(hostname, options, callback as never);

    if (!OVERRIDDEN.has(hostname)) return fallback();

    resolver
      .resolve4(hostname)
      .then((addresses) => {
        if (addresses.length === 0) return fallback();
        if (options.all) callback(null, addresses.map((address) => ({ address, family: 4 })));
        else callback(null, addresses[0], 4);
      })
      .catch(fallback);
  };

  setGlobalDispatcher(new Agent({ connect: { lookup } as never }));
  console.log(`[dns] resolving ${[...OVERRIDDEN].join(", ")} via ${servers.join(", ")}`);
}

