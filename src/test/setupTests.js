import "@testing-library/jest-dom/vitest";

if (typeof window !== "undefined") {
  window.HTMLElement.prototype.scrollIntoView = function () {};
  if (window.HTMLMediaElement) {
    window.HTMLMediaElement.prototype.play = function () {
      return Promise.resolve();
    };
    window.HTMLMediaElement.prototype.pause = function () {};
  }
}
