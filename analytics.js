(function (globalScope) {
  "use strict";

  const MEASUREMENT_ID = "G-8CSWRM9EYG";
  const ALLOWED_TRIGGER_TYPES = new Set(["manual", "preset", "history", "quick", "option"]);
  const ALLOWED_TIME_MODES = new Set(["departure", "arrival"]);
  const ALLOWED_MODE_LABELS = new Set(["最安", "最速", "乗換少", "標準"]);
  const ALLOWED_VOTE_STATUSES = new Set(["delay", "normal"]);
  const ALLOWED_RESULT_STATES = new Set(["ok", "rate_limited", "error"]);
  const ALLOWED_GUIDE_SLUGS = new Set([
    "top",
    "guides-index",
    "toei-free-pass",
    "silver-pass",
    "toei-bus-barrier-free",
    "tokyo-subway-ticket-en"
  ]);
  const ALLOWED_CTA_TYPES = new Set(["web_tool", "google_play", "guide_link"]);
  const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

  function isLocalEnvironment(loc) {
    if (!loc || typeof loc !== "object") {
      return true;
    }
    if (loc.protocol === "file:") {
      return true;
    }
    const hostname = String(loc.hostname || "").toLowerCase();
    if (!hostname || LOCAL_HOSTNAMES.has(hostname)) {
      return true;
    }
    return false;
  }

  function createAnalyticsClient(options = {}) {
    const getLocation = () => (options.location !== undefined ? options.location : globalScope.location || null);
    const getGtag = () => {
      if (typeof options.gtag === "function") {
        return options.gtag;
      }
      return typeof globalScope.gtag === "function" ? globalScope.gtag : null;
    };

    function isEnabled() {
      if (isLocalEnvironment(getLocation())) {
        return false;
      }
      return typeof getGtag() === "function";
    }

    function sendEvent(eventName, safeParams) {
      if (!isEnabled()) {
        return false;
      }
      try {
        const gtagFn = getGtag();
        gtagFn("event", eventName, safeParams);
        return true;
      } catch (_err) {
        return false;
      }
    }

    function trackSearch(rawParams = {}) {
      if (!rawParams || typeof rawParams !== "object") {
        return false;
      }
      const triggerType = rawParams.trigger_type;
      if (!ALLOWED_TRIGGER_TYPES.has(triggerType)) {
        return false;
      }
      const rawCount = Number(rawParams.result_count);
      const safeParams = {
        trigger_type: triggerType,
        use_toei_pass: Boolean(rawParams.use_toei_pass),
        accessible_transfer: Boolean(rawParams.accessible_transfer),
        include_toei_bus: Boolean(rawParams.include_toei_bus),
        time_mode: ALLOWED_TIME_MODES.has(rawParams.time_mode) ? rawParams.time_mode : "departure",
        result_count: Number.isFinite(rawCount) ? Math.max(0, Math.floor(rawCount)) : 0
      };
      return sendEvent("route_search", safeParams);
    }

    function trackTabSelect(rawParams = {}) {
      if (!rawParams || typeof rawParams !== "object") {
        return false;
      }
      const rawIdx = Number(rawParams.route_index);
      const safeParams = {
        route_index: Number.isFinite(rawIdx) ? Math.max(0, Math.floor(rawIdx)) : 0,
        mode_label: ALLOWED_MODE_LABELS.has(rawParams.mode_label) ? rawParams.mode_label : "標準"
      };
      return sendEvent("route_tab_select", safeParams);
    }

    function trackDelayVote(rawParams = {}) {
      if (!rawParams || typeof rawParams !== "object") {
        return false;
      }
      if (!ALLOWED_VOTE_STATUSES.has(rawParams.vote_status)) {
        return false;
      }
      const safeParams = {
        vote_status: rawParams.vote_status,
        result_state: ALLOWED_RESULT_STATES.has(rawParams.result_state) ? rawParams.result_state : "error"
      };
      return sendEvent("delay_vote_submit", safeParams);
    }

    function trackGuideCta(rawParams = {}) {
      if (!rawParams || typeof rawParams !== "object") {
        return false;
      }
      if (!ALLOWED_GUIDE_SLUGS.has(rawParams.guide_slug) || !ALLOWED_CTA_TYPES.has(rawParams.cta_type)) {
        return false;
      }
      return sendEvent("guide_cta_click", {
        guide_slug: rawParams.guide_slug,
        cta_type: rawParams.cta_type
      });
    }

    const boundCtaElements = typeof WeakSet === "function" ? new WeakSet() : null;

    function bindGuideCtaTracking(targetDoc) {
      const doc = targetDoc || globalScope.document;
      if (!doc) {
        return 0;
      }
      const attach = () => {
        if (typeof doc.querySelectorAll !== "function") {
          return 0;
        }
        const elements = doc.querySelectorAll("[data-guide-slug][data-cta-type]");
        let boundCount = 0;
        for (const el of elements) {
          if (!el || typeof el.addEventListener !== "function" || typeof el.getAttribute !== "function") {
            continue;
          }
          if (boundCtaElements && boundCtaElements.has(el)) {
            continue;
          }
          if (boundCtaElements) {
            boundCtaElements.add(el);
          }
          el.addEventListener("click", () => {
            trackGuideCta({
              guide_slug: el.getAttribute("data-guide-slug"),
              cta_type: el.getAttribute("data-cta-type")
            });
          });
          boundCount++;
        }
        return boundCount;
      };
      if (doc.readyState === "loading" && typeof doc.addEventListener === "function") {
        doc.addEventListener("DOMContentLoaded", attach, { once: true });
        return 0;
      }
      return attach();
    }

    return {
      MEASUREMENT_ID,
      isEnabled,
      trackSearch,
      trackTabSelect,
      trackDelayVote,
      trackGuideCta,
      bindGuideCtaTracking
    };
  }

  const exported = {
    MEASUREMENT_ID,
    ALLOWED_TRIGGER_TYPES,
    ALLOWED_TIME_MODES,
    ALLOWED_MODE_LABELS,
    ALLOWED_VOTE_STATUSES,
    ALLOWED_RESULT_STATES,
    ALLOWED_GUIDE_SLUGS,
    ALLOWED_CTA_TYPES,
    isLocalEnvironment,
    createAnalyticsClient
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    globalScope.ToeiAnalyticsFactory = exported;
    globalScope.ToeiAnalytics = createAnalyticsClient();
    if (globalScope.document) {
      globalScope.ToeiAnalytics.bindGuideCtaTracking(globalScope.document);
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
