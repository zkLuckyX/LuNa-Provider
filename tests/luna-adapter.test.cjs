const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const esbuild = require("esbuild");

const ROOT = path.resolve(__dirname, "..");

async function loadRuntime(fetchImpl) {
  const polyfills = fs.readFileSync(
    path.join(ROOT, "luna-adapter", "polyfills.js"),
    "utf8",
  );
  const built = await esbuild.build({
    entryPoints: [path.join(ROOT, "luna-adapter", "runtime.ts")],
    bundle: true,
    platform: "browser",
    format: "iife",
    globalName: "__LunaRuntime",
    target: "es2018",
    write: false,
  });
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error() {}, info() {} },
    setTimeout,
    clearTimeout,
    fetch:
      fetchImpl ||
      (async () => ({
        status: 200,
        headers: { "content-type": "application/json" },
        body: "{}",
      })),
  });
  vm.runInContext(polyfills, ctx);
  vm.runInContext(built.outputFiles[0].text, ctx);
  return { ctx, createLunaProvider: ctx.__LunaRuntime.createLunaProvider };
}

test("URLShim normalizes hash and pathname like WHATWG URL", async () => {
  const { ctx } = await loadRuntime();
  const u = new ctx.URL("https://example.com/path/");
  u.hash = "cinemetaMeta=%7B%22imdbId%22%3A%22tt123%22%7D";
  assert.equal(
    u.href,
    "https://example.com/path/#cinemetaMeta=%7B%22imdbId%22%3A%22tt123%22%7D",
  );
  u.hash = "";
  assert.equal(u.href, "https://example.com/path/");
  u.pathname = "movies/123";
  assert.equal(u.pathname, "/movies/123");
});

test("getDetail deduplicates multi-quality series episodes, strips sizes, preserves season 0, and rejects 0p", async () => {
  const { createLunaProvider } = await loadRuntime();
  const streamCalls = [];
  const provider = createLunaProvider({
    meta: { display_name: "TestSeries", value: "testSeries", version: "1.0", type: "global" },
    logoUrl: "",
    defaultBaseUrl: "https://example.com",
    urlsFallback: {},
    catalogMod: { catalog: [{ title: "Home", filter: "/home" }] },
    postsMod: {
      getPosts: async () => [
        { title: "Download Show", link: "/show", image: "//image.tmdb.org/p.jpg" },
        { title: "Download Show", link: "/show", image: "//image.tmdb.org/p.jpg" },
      ],
    },
    metaMod: {
      getMeta: async () => ({
        title: "Download Dexter: Resurrection",
        image: "//image.tmdb.org/bg.jpg",
        poster: "//image.tmdb.org/poster.jpg",
        synopsis: "Desc 2026",
        imdbId: "tt1234567",
        type: "series",
        linkList: [
          {
            title: "Specials",
            seasonNumber: 0,
            directLinks: [{ title: "S0E1 Special [220MB/E]", link: "s0e1", type: "series" }],
          },
          {
            title: "Season 2 480p",
            quality: "480p",
            directLinks: [
              { title: "Episode-01 8.25 GB", link: "ep1-480", type: "series" },
              { title: "Episode-02 6.58 GB", link: "ep2-480", type: "series" },
            ],
          },
          {
            title: "Season 2 720p",
            quality: "720p",
            directLinks: [
              { title: "Episode-01 - Risky Business 2.23 GB", link: "ep1-720", type: "series" },
              { title: "Episode-02 - Fallen 1.41 GB", link: "ep2-720", type: "series" },
            ],
          },
          {
            title: "Season 2 1080p",
            quality: "1080p",
            directLinks: [
              { title: "Episode-01", link: "ep1-1080", type: "series" },
              { title: "Episode-02", link: "ep2-1080", type: "series" },
            ],
          },
        ],
      }),
    },
    streamMod: {
      getStream: async ({ link }) => {
        streamCalls.push(link);
        if (link === "ep1-480") {
          return [{ server: "Mirror", link: "https://cdn.example.com/ep1-480.mp4", type: "mp4", quality: "0" }];
        }
        if (link === "ep1-720") {
          return [{ server: "HLS", link: "https://cdn.example.com/ep1-720.m3u8", type: "m3u8", quality: "720" }];
        }
        return [
          { server: "HD 1080p", link: "https://cdn.example.com/ep1-1080.mp4", type: "mp4", quality: "0p" },
          { server: "Slow", link: "https://video.googleusercontent.com/ep1.mp4", type: "mp4", quality: "1080" },
        ];
      },
    },
  });

  const home = await provider.getHome();
  assert.equal(home[0].items.length, 1);
  assert.equal(home[0].items[0].title, "Show");
  assert.equal(home[0].items[0].cover, "https://image.tmdb.org/p.jpg");

  const detail = await provider.getDetail("/show");
  assert.equal(detail.title, "Dexter: Resurrection");
  assert.equal(detail.cover, "https://image.tmdb.org/poster.jpg");
  assert.equal(detail.episodes.length, 3);
  assert.equal(detail.episodes[0].season, 0);
  assert.equal(detail.episodes[0].title, "S0E1 Special");
  assert.equal(detail.episodes[1].season, 2);
  assert.equal(detail.episodes[1].number, 1);
  assert.equal(detail.episodes[1].title, "Episode-01 - Risky Business");
  assert.equal(detail.episodes[2].title, "Episode-02 - Fallen");

  const sources = await provider.getVideoSources(detail.episodes[1].url);
  assert.deepEqual(streamCalls.sort(), ["ep1-1080", "ep1-480", "ep1-720"]);
  assert.equal(sources.length, 4);
  assert.equal(sources[0].container, "hls");
  // "0p" falls back to server hint "1080p", "0" falls back to target hint "480p".
  assert.equal(sources[1].quality, "1080p");
  assert.equal(sources[2].quality, "480p");
  assert.match(sources[3].url, /googleusercontent/);
});

test("getDetail merges multi-quality movies and keeps multi-part / multi-year entries separate", async () => {
  const { createLunaProvider } = await loadRuntime();
  const makeMovie = (linkList) =>
    createLunaProvider({
      meta: { display_name: "TestMovie", value: "testMovie", version: "1.0", type: "global" },
      logoUrl: "",
      defaultBaseUrl: "https://example.com",
      urlsFallback: {},
      catalogMod: { catalog: [] },
      postsMod: {},
      metaMod: {
        getMeta: async () => ({
          title: "Sample Film",
          image: "",
          synopsis: "",
          imdbId: "",
          type: "movie",
          linkList,
        }),
      },
      streamMod: {
        getStream: async ({ link }) => [
          { server: "S", link: `https://cdn.example.com/${link}.mp4`, type: "mp4" },
        ],
      },
    });

  const qDetail = await makeMovie([
    { title: "480p", directLinks: [{ title: "480p", link: "m-480", type: "movie" }] },
    { title: "1080p", directLinks: [{ title: "1080p", link: "m-1080", type: "movie" }] },
  ]).getDetail("/film");
  assert.equal(qDetail.episodes.length, 1);
  assert.equal((await makeMovie([]).getVideoSources(qDetail.episodes[0].url)).length, 2);

  const partDetail = await makeMovie([
    {
      title: "Parts",
      directLinks: [
        { title: "Part 1", link: "p1", type: "movie" },
        { title: "Part 2", link: "p2", type: "movie" },
      ],
    },
  ]).getDetail("/epic");
  assert.equal(partDetail.episodes.length, 2);

  const yearDetail = await makeMovie([
    {
      title: "Seasons",
      directLinks: [
        { title: "Money-Heist-(2021)-Telugu", link: "y21", type: "movie" },
        { title: "Money-Heist-(2020)-Telugu", link: "y20", type: "movie" },
      ],
    },
  ]).getDetail("/mh");
  assert.equal(yearDetail.episodes.length, 2);
});

test("HLS master playlist expands muxed variants and preserves separate-audio masters", async () => {
  const muxedUrl = "https://stream.example.com/muxed/master.m3u8";
  const audioUrl = "https://stream.example.com/audio/master.m3u8";
  let fetchCount = 0;
  const { createLunaProvider } = await loadRuntime(async (url) => {
    fetchCount++;
    if (url === muxedUrl) {
      return {
        status: 200,
        headers: { "content-type": "application/vnd.apple.mpegurl" },
        body: [
          "#EXTM3U",
          "#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1920x1080",
          "1080/index.m3u8",
          "#EXT-X-STREAM-INF:BANDWIDTH=1500000,RESOLUTION=1280x720",
          "720/index.m3u8",
        ].join("\n"),
      };
    }
    if (url === audioUrl) {
      return {
        status: 200,
        headers: { "content-type": "application/vnd.apple.mpegurl" },
        body: [
          "#EXTM3U",
          '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",LANGUAGE="hin",URI="hin.m3u8"',
          '#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1920x1080,AUDIO="a"',
          "1080/index.m3u8",
          '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=854x480,AUDIO="a"',
          "480/index.m3u8",
        ].join("\n"),
      };
    }
    return { status: 404, headers: {}, body: "" };
  });

  const provider = createLunaProvider({
    meta: { display_name: "HLS", value: "hls", version: "1.0", type: "global" },
    logoUrl: "",
    defaultBaseUrl: "https://example.com",
    urlsFallback: {},
    catalogMod: { catalog: [] },
    postsMod: {},
    metaMod: {},
    streamMod: {
      getStream: async ({ link }) => [{ server: "Main", link, type: "m3u8" }],
    },
  });

  const muxed = await provider.getVideoSources(muxedUrl);
  assert.equal(muxed.length, 3);
  assert.deepEqual(
    Array.from(muxed, (x) => x.quality),
    ["1080p", "720p", "auto"],
  );
  assert.equal(muxed[0].url, "https://stream.example.com/muxed/1080/index.m3u8");

  const multiAudio = await provider.getVideoSources(audioUrl);
  assert.equal(multiAudio.length, 1);
  assert.equal(multiAudio[0].url, audioUrl);
  assert.match(multiAudio[0].label, /1080p\/480p/);

  // Cache hit: second call should not re-fetch master playlist.
  const before = fetchCount;
  await provider.getVideoSources(audioUrl);
  assert.equal(fetchCount, before);
});

test("provider downloadOptions are preserved and muxed variants expand without re-fetching", async () => {
  let fetched = 0;
  const { createLunaProvider } = await loadRuntime(async () => {
    fetched++;
    return { status: 500, headers: {}, body: "" };
  });

  const provider = createLunaProvider({
    meta: { display_name: "DL", value: "dl", version: "1.0", type: "global" },
    logoUrl: "",
    defaultBaseUrl: "https://example.com",
    urlsFallback: {},
    catalogMod: { catalog: [] },
    postsMod: {},
    metaMod: {},
    streamMod: {
      getStream: async ({ link }) => {
        if (link === "muxed") {
          return [
            {
              server: "Srv",
              link: "https://cdn.example.com/muxed/master.m3u8",
              type: "m3u8",
              downloadOptions: [
                { id: "1080p", quality: "1080p", link: "https://cdn.example.com/muxed/1080.m3u8", type: "m3u8" },
                { id: "720p", quality: "720p", link: "https://cdn.example.com/muxed/720.m3u8", type: "m3u8" },
              ],
            },
          ];
        }
        return [
          {
            server: "Multi",
            link: "https://cdn.example.com/multi/master.m3u8",
            type: "m3u8",
            downloadOptions: [
              {
                id: "1080p-hin",
                quality: "1080p",
                audio: "Hindi",
                link: "https://cdn.example.com/multi/1080.m3u8",
                audioLink: "https://cdn.example.com/multi/hin.m3u8",
                type: "m3u8",
              },
            ],
          },
        ];
      },
    },
  });

  const muxed = await provider.getVideoSources("muxed");
  assert.equal(muxed.length, 3);
  assert.deepEqual(
    Array.from(muxed, (x) => x.quality),
    ["1080p", "720p", "auto"],
  );
  assert.equal(muxed[2].downloadOptions.length, 2);

  const split = await provider.getVideoSources("split");
  assert.equal(split.length, 1);
  assert.equal(split[0].downloadOptions[0].audioLink, "https://cdn.example.com/multi/hin.m3u8");
  assert.match(split[0].label, /\[1080p\]/);
  assert.equal(fetched, 0);
});

test("runtime forwards status 0 errors, uses urls.json fallback on res.text() errors, surfaces getHome errors, and disables redirects on maxRedirects=0", async () => {
  const seenOpts = [];
  const { createLunaProvider } = await loadRuntime(async (url, opts) => {
    seenOpts.push({ url, opts });
    if (String(url).includes("urls.json")) {
      return {
        ok: false,
        status: 0,
        headers: {},
        error: "Unable to resolve host raw.githubusercontent.com",
        body: "",
        text: async () => "",
      };
    }
    if (String(url).includes("dead.example")) {
      return {
        ok: false,
        status: 0,
        headers: {},
        error: "Unable to resolve host dead.example",
        body: "",
        text: async () => "",
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true }),
      text: async () => JSON.stringify({ ok: true }),
    };
  });

  const provider = createLunaProvider({
    meta: { display_name: "ErrTest", value: "errTest", version: "1.0", type: "global" },
    logoUrl: "",
    defaultBaseUrl: "https://example.com",
    urlsFallback: { sample: { url: "https://fallback.example" } },
    catalogMod: {
      catalog: [
        { title: "Row 1", filter: "/r1" },
        { title: "Row 2", filter: "/r2" },
      ],
    },
    postsMod: {
      getPosts: async ({ filter, providerContext }) => {
        if (filter === "/r1") {
          const urlsRes = await providerContext.axios.get(
            "https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/refs/heads/main/urls.json",
          );
          assert.equal(urlsRes.data.sample.url, "https://fallback.example");
          await providerContext.axios.get("https://redirect.example/hop", { maxRedirects: 0 });
        }
        await providerContext.axios.get("https://dead.example/list");
        return [];
      },
    },
    metaMod: {},
    streamMod: {},
  });

  await assert.rejects(
    () => provider.getHome(),
    /Network error: Unable to resolve host dead\.example/,
  );
  const hopCall = seenOpts.find((c) => String(c.url).includes("redirect.example"));
  assert.ok(hopCall);
  assert.equal(hopCall.opts.redirect, "manual");
  assert.equal(hopCall.opts.followRedirects, false);
});
