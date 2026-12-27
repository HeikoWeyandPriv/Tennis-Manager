/* global addEventListener, document, indexedDB, performance, requestAnimationFrame */
/**
 * Shows in the window title what the experiment measures (issue #191): how often the program
 * was started, how long the start took and how many frames per second are drawn. Both shells
 * run this script next to the unchanged game, before the page is loaded.
 *
 * @param {string} shell Name of the shell.
 * @param {number} startedAt When the program was started, in milliseconds since 1970.
 */
globalThis.measure = function measure(shell, startedAt) {
  /** Counts the starts where the game will keep its data later (IndexedDB, ADR 0007). */
  function countStart() {
    return new Promise((resolve, reject) => {
      const opening = indexedDB.open("windows-experiment", 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore("numbers");
      opening.onerror = () => reject(opening.error);
      opening.onsuccess = () => {
        const transaction = opening.result.transaction("numbers", "readwrite");
        const store = transaction.objectStore("numbers");
        const reading = store.get("starts");
        let starts = 1;
        reading.onsuccess = () => {
          starts = (reading.result ?? 0) + 1;
          store.put(starts, "starts");
        };
        transaction.oncomplete = () => resolve(starts);
        transaction.onerror = () => reject(transaction.error);
      };
    });
  }

  const parts = { starts: "Start ?", startTime: "Platz noch nicht sichtbar", frames: "" };
  const showTitle = () => {
    document.title = [`Tennis Manager (${shell})`, parts.starts, parts.startTime, parts.frames]
      .filter((part) => part !== "")
      .join(" · ");
  };

  let isCourtVisible = false;
  let frames = 0;
  let countedSince = performance.now();
  const onFrame = (now) => {
    if (!isCourtVisible && document.querySelector("canvas") !== null) {
      isCourtVisible = true;
      // The canvas is there; its first picture is on the screen one frame later.
      requestAnimationFrame(() => {
        const seconds = (Date.now() - startedAt) / 1000;
        parts.startTime = `${seconds.toFixed(1).replace(".", ",")} s`;
        showTitle();
      });
    }
    frames += 1;
    if (now - countedSince >= 1000) {
      parts.frames = `${Math.round((frames * 1000) / (now - countedSince))} Bilder/s`;
      frames = 0;
      countedSince = now;
      showTitle();
    }
    requestAnimationFrame(onFrame);
  };

  addEventListener("DOMContentLoaded", () => {
    requestAnimationFrame(onFrame);
    countStart().then(
      (starts) => {
        parts.starts = `Start ${starts}`;
        showTitle();
      },
      () => {
        parts.starts = "Speichern geht nicht";
        showTitle();
      },
    );
  });
};
