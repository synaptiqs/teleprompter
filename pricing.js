// Load ClickPrompt Pro display prices from the Worker so the paywall
// and legal pages show what the active checkout actually charges.
// If the request fails or JavaScript is off, the HTML already shows
// the Lemon Squeezy prices (the default, currently charged amounts).
(function () {
  var API_BASE = "https://teleprompter-script-api.synaptiqs.workers.dev";
  window.CLICKPROMPT_API_BASE = API_BASE;

  var STYLE_KEYS = {
    perMo: "perMo",
    perMonth: "perMonth",
    perYr: "perYr",
    perYear: "perYear",
    usd: "usd",
    oneTime: "oneTime",
    button: "button",
  };

  function applyClickPromptPricing(data) {
    if (!data || !data.prices) return;
    window.CLICKPROMPT_PRICING = data;
    var nodes = document.querySelectorAll("[data-plan-price]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var plan = el.getAttribute("data-plan-price");
      var style = el.getAttribute("data-plan-price-style") || "usd";
      var rec = data.prices[plan];
      var key = STYLE_KEYS[style] || "usd";
      if (rec && rec[key]) el.textContent = rec[key];
    }
    var ev;
    try {
      ev = new Event("clickprompt:pricing");
    } catch (e) {
      ev = document.createEvent("Event");
      ev.initEvent("clickprompt:pricing", false, false);
    }
    document.dispatchEvent(ev);
  }

  function loadClickPromptPricing() {
    return fetch(API_BASE + "/api/pricing")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.prices) applyClickPromptPricing(data);
        return data || null;
      })
      .catch(function () { return null; });
  }

  window.applyClickPromptPricing = applyClickPromptPricing;
  window.loadClickPromptPricing = loadClickPromptPricing;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      loadClickPromptPricing();
    });
  } else {
    loadClickPromptPricing();
  }
})();
