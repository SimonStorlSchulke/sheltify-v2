/**
 * Opens the browser's file dialog and resolves with the chosen files, or null if it was cancelled.
 *
 * The input is attached to the document while the dialog is open: mobile browsers send the page to the
 * background while the camera or file app is shown and may garbage collect a detached input, so its
 * change event would never fire.
 */
export function pickFiles(options: { accept?: string, multiple?: boolean } = {}): Promise<FileList | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    if (options.accept) input.accept = options.accept;
    input.multiple = options.multiple ?? false;
    input.style.display = 'none';

    const finish = (files: FileList | null) => {
      input.remove();
      resolve(files && files.length > 0 ? files : null);
    };
    input.addEventListener('change', () => finish(input.files), { once: true });
    input.addEventListener('cancel', () => finish(null), { once: true });

    document.body.appendChild(input);
    input.click();
  });
}
