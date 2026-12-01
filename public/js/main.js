/**
 * @file Browser behaviour: closing alerts and confirming deletes.
 * Loaded as an ES module, so it runs after the page is parsed and creates no
 * global variables.
 */

/** How long a flash message stays on screen, in milliseconds. */
const ALERT_TIMEOUT_MS = 5000;
/** Length of the fade-out animation, in milliseconds. */
const FADE_MS = 400;

/**
 * Fades an alert out and removes it. Skips the animation if the system asks
 * for reduced motion.
 *
 * @param {HTMLElement} alert - The `.alert` element
 * @returns {Promise<void>} Resolves once the element is gone
 */
async function dismiss(alert) {
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    await alert.animate([{ opacity: 1 }, { opacity: 0 }], FADE_MS).finished;
  }
  alert.remove();
}

// Event delegation: one listener on the document handles every close button
document.addEventListener("click", (event) => {
  const button = event.target.closest(".alert .btn-close");
  if (button) {
    dismiss(button.closest(".alert"));
  }
});

// Flash messages also fade out by themselves, unless the mouse is over them.
// Only they carry data-autodismiss; validation errors stay.
for (const alert of document.querySelectorAll(".alert[data-autodismiss]")) {
  /** Starts the countdown and returns its id, for cancelling. */
  const start = () => setTimeout(() => dismiss(alert), ALERT_TIMEOUT_MS);
  let timer = start();
  alert.addEventListener("mouseenter", () => clearTimeout(timer));
  alert.addEventListener("mouseleave", () => (timer = start()));
}

/**
 * The confirmation dialog, present only on the author's own article page.
 *
 * Delete flow: button (views/article.ejs) -> dialog -> DELETE /articles/:id
 * (src/routes/articles.ts) -> flash message -> home page.
 */
const dialog = document.getElementById("delete-dialog");

if (dialog) {
  // The button carries data-id and data-csrf, read through `dataset`
  const trigger = document.querySelector(".delete-article");
  const error = dialog.querySelector(".delete-error");
  const buttons = dialog.querySelectorAll("button");

  /**
   * Disables the dialog's buttons while a request is running.
   *
   * @param {boolean} busy - Whether a request is in progress
   */
  const setBusy = (busy) => {
    for (const button of buttons) {
      button.disabled = busy;
    }
  };

  /**
   * Shows why deleting failed and lets the user try again.
   *
   * @param {number|string} reason - HTTP status code or a short description
   */
  const showError = (reason) => {
    error.textContent = `Could not delete the article (${reason})`;
    error.hidden = false;
    setBusy(false);
  };

  // Step 1: ask for confirmation. showModal() also lets Esc close the dialog
  trigger.addEventListener("click", () => {
    error.hidden = true;
    dialog.showModal();
  });

  dialog.querySelector(".cancel-delete").addEventListener("click", () => {
    dialog.close();
  });

  // Step 2: send the request
  dialog.querySelector(".confirm-delete").addEventListener("click", async () => {
    setBusy(true);
    try {
      // HTML forms cannot send DELETE, hence fetch
      const response = await fetch(`/articles/${trigger.dataset.id}`, {
        method: "DELETE",
        headers: {
          "X-CSRF-Token": trigger.dataset.csrf,
          // Makes the server answer with a status code instead of a redirect
          "X-Requested-With": "XMLHttpRequest",
        },
      });
      // Step 3: on success, load the home page, which shows the message
      if (response.ok) {
        window.location.href = "/";
        return;
      }
      // The server answered with an error such as 403 or 404
      console.error("Delete failed", response);
      showError(response.status);
    // fetch only throws when no answer arrived at all
    } catch (err) {
      console.error(err);
      showError("network error");
    }
  });
}
