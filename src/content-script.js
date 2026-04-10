(function monitorUrlChanges() {
  function notifyUrlChange() {
    browser.runtime.sendMessage({
      type: "PAGE_URL_CHANGED",
      url: window.location.href
    }).catch(() => {
      // Ignore occasional races while extension background initializes.
    });
  }

  function triggerLocationEvent() {
    window.dispatchEvent(new Event("extension-locationchange"));
  }

  const originalPushState = history.pushState;
  history.pushState = function patchedPushState() {
    const result = originalPushState.apply(this, arguments);
    triggerLocationEvent();
    return result;
  };

  const originalReplaceState = history.replaceState;
  history.replaceState = function patchedReplaceState() {
    const result = originalReplaceState.apply(this, arguments);
    triggerLocationEvent();
    return result;
  };

  window.addEventListener("popstate", notifyUrlChange);
  window.addEventListener("hashchange", notifyUrlChange);
  window.addEventListener("extension-locationchange", notifyUrlChange);

  notifyUrlChange();
})();

