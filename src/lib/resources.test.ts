import assert from "node:assert/strict";
import { test } from "node:test";
import { APPS } from "./content.ts";
import { AUDIENCES, allResources, resourcesFor, RESOURCE_AUDIENCES, unplacedResources } from "./resources.ts";

test("every app and site resource is listed for at least one audience (a new app is never left off /resources)", () => {
  assert.deepEqual(unplacedResources(), []);
  for (const slug of Object.keys(RESOURCE_AUDIENCES)) {
    if (slug === "group-buying") continue;
    assert.ok(allResources().some((entry) => entry.slug === slug), `${slug} is mapped but not a resource`);
  }
});

test("each resource appears once in the A to Z list, so /apps#slug anchors keep working", () => {
  const slugs = allResources().map((entry) => entry.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const app of [...APPS.hope, ...APPS.church, ...APPS.practical]) {
    if (app.slug === "group-buying") continue;
    assert.ok(slugs.includes(app.slug), app.slug);
  }
});

test("the buying catalogs serve churches, associations, ministries, and businesses; every audience has resources", () => {
  for (const id of ["church", "association", "ministry", "business"] as const) {
    assert.ok(resourcesFor(id).some((entry) => entry.slug === "buying-catalogs"), id);
  }
  for (const audience of AUDIENCES) assert.ok(resourcesFor(audience.id).length > 0, audience.id);
});
