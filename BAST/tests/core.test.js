import test from "node:test";
import assert from "node:assert/strict";
import { assessRuntime, shouldSuggestDiscard } from "../modules/resource-governor.js";
import { mergeFirewallPolicy, describeFirewallPolicy } from "../modules/behavior-firewall.js";
import { safePageUrl, validateSnapshot, linkMatchesPage } from "../modules/archive-engine.js";
import { normalizePrice, comparePrice, priceKey } from "../modules/price-integrity.js";
import { attestationReadiness } from "../modules/attestation.js";

test("resource governor classifies high page pressure",()=>{
  const result=assessRuntime({longTaskMs:1800,heapBytes:600000000,domNodes:13000,thirdPartyOrigins:40});
  assert.equal(result.level,"high");assert.equal(shouldSuggestDiscard(result),true);
});
test("firewall accepts only explicit true values",()=>{
  const policy=mergeFirewallPolicy({restoreCopy:true,normalizeScroll:1});
  assert.equal(policy.restoreCopy,true);assert.equal(policy.normalizeScroll,false);
  assert.equal(describeFirewallPolicy(policy).count,1);
});
test("archive URLs strip query strings and reject unsafe schemes",()=>{
  assert.equal(safePageUrl("https://example.com/p?a=secret#part"),"https://example.com/p");
  assert.equal(safePageUrl("javascript:alert(1)"),null);
  assert.equal(validateSnapshot({url:"https://example.com",html:"<html><body>ok</body></html>"}).ok,true);
  assert.equal(linkMatchesPage("https://example.com/item?x=1","https://example.com/item?y=2"),true);
});
test("price history compares observations without claiming intent",()=>{
  assert.equal(normalizePrice("$1,299.50"),1299.5);
  assert.deepEqual(comparePrice(100,125),{previous:100,current:125,delta:25,percentage:25,direction:"increase"});
  assert.equal(priceKey("https://Example.com"," Item "),"https://example.com|item|AUD");
});
test("attestation reports that a relying-party verifier is required",()=>{
  assert.equal(attestationReadiness().supported,false);
});
