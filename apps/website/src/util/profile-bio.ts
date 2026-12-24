import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

/** A person's Markdown bio as HTML that is safe to print on a page. */
export function renderBio(bio: string | null | undefined): string {
	return sanitizeHtml(marked.parse(bio ?? '', { async: false }));
}
