import { useApp } from '../store/app';

/** Every copy button: puts the text on the clipboard and says so, or says that it could not. */
export async function copy(what: string, text: string, showText = false) {
  const { toast } = useApp.getState();
  try { await navigator.clipboard.writeText(text); toast({ tone: 'success', title: `${what} copied`, detail: showText ? text : undefined }); }
  catch { toast({ tone: 'error', title: `${what} not copied`, detail: 'The browser did not allow it. Select the text and copy it by hand.' }); }
}
