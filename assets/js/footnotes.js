(() => {
  const post = document.querySelector('.blog-post');
  if (!post || !('showPopover' in HTMLElement.prototype)) return;

  let active;

  function positionPreview() {
    if (!active) return;
    const { marker, preview } = active;
    const bounds = marker.getBoundingClientRect();
    const viewport = document.documentElement.clientHeight;
    if (bounds.bottom < 0 || bounds.top > viewport) {
      preview.hidePopover();
      return;
    }

    const height = preview.offsetHeight;
    const below = bounds.bottom + 10;
    const above = bounds.top - height - 10;
    preview.style.top = (below + height <= viewport ? below : Math.max(8, above)) + 'px';
  }

  post.querySelectorAll('sup > a.footnote').forEach(link => {
    const note = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!note) return;

    const number = link.textContent.trim();
    const preview = document.createElement('aside');
    preview.className = 'footnote-preview';
    preview.id = 'preview-' + link.parentElement.id;
    preview.popover = 'auto';
    preview.setAttribute('aria-label', 'Footnote ' + number);
    for (const child of note.childNodes) preview.append(child.cloneNode(true));
    preview.querySelectorAll('.reversefootnote').forEach(backlink => backlink.remove());
    preview.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
    post.append(preview);

    // The original link and endnote work as usual without popover support.
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'footnote-marker';
    marker.textContent = number;
    marker.setAttribute('aria-label', 'Footnote ' + number);
    marker.popoverTargetElement = preview;
    link.replaceWith(marker);

    let closeTimer;
    let pinned = false;
    function closeAfterLeave(event) {
      if (event.pointerType === 'mouse' && !pinned) {
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => {
          if (!preview.contains(document.activeElement)) preview.hidePopover();
        }, 350);
      }
    }

    marker.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      clearTimeout(closeTimer);
      preview.showPopover({ source: marker });
    });
    marker.addEventListener('pointerleave', closeAfterLeave);
    preview.addEventListener('pointerenter', () => clearTimeout(closeTimer));
    preview.addEventListener('pointerleave', closeAfterLeave);
    marker.addEventListener('click', () => {
      clearTimeout(closeTimer);
      marker.popoverTargetAction = pinned ? 'hide' : 'show';
      pinned = !pinned;
    });
    preview.addEventListener('click', event => {
      if (event.target.closest('a[href]')) preview.hidePopover();
    });
    preview.addEventListener('beforetoggle', event => {
      if (event.newState === 'open') {
        active = { marker, preview };
        requestAnimationFrame(positionPreview);
      } else {
        clearTimeout(closeTimer);
        pinned = false;
        if (active && active.preview === preview) active = null;
      }
    });
  });

  window.addEventListener('resize', positionPreview);
  window.addEventListener('scroll', positionPreview, { passive: true });
})();
