/** Report a click on the mask; the main process decides what a dismissal means. */
document.addEventListener('mousedown', function (event) {
  // Only a primary-button press counts: a right-click is a context-menu gesture the
  // mask has no menu for, and dragging a selection out of the page should not
  // close the panel the user is working in.
  if (event.button !== 0) return
  if (window.dshScrim) window.dshScrim.dismiss()
})
