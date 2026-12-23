import { expect, test } from "bun:test";
import { buildRobotsTxt, buildSitemap, sitePaths } from "./vite-plugin-seo.js";

test("the sitemap lists every page once", async () => {
  const paths = await sitePaths();
  expect(new Set(paths).size).toBe(paths.length);
  expect(paths).toContain("/");
  expect(paths).toContain("/api/create_channel");
  expect(paths).toContain("/changelog");
  expect(paths.some((path) => path.startsWith("/plans/"))).toBe(true);
});

test("the sitemap uses full URLs and escapes them", () => {
  expect(buildSitemap("https://docs.example.com", ["/a?b=1&c=2"])).toContain(
    "<loc>https://docs.example.com/a?b=1&amp;c=2</loc>"
  );
});

test("robots.txt asks every crawler to stay out", () => {
  expect(buildRobotsTxt(undefined)).toContain("User-agent: *\nDisallow: /");
});

test("robots.txt names the sitemap only when the site URL is known", () => {
  expect(buildRobotsTxt("https://docs.example.com")).toContain(
    "Sitemap: https://docs.example.com/sitemap.xml"
  );
  expect(buildRobotsTxt(undefined)).not.toContain("Sitemap");
});
