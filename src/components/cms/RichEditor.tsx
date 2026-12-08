"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, Node, mergeAttributes, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { MediaPicker } from "./MediaPicker";

/**
 * The article title is the page's only H1, so body headings run H2–H4 (as on the
 * public site, see src/lib/content/html.ts). Pasted or imported H1 becomes H2 and
 * H5/H6 become H4 instead of being flattened into paragraphs.
 */
export function normalizeHeadings(html: string): string {
  return html.replace(/<(\/?)h([1-6])(?=[\s>])/gi, (_m, close: string, level: string) => {
    const n = Number(level);
    return `<${close}h${n === 1 ? 2 : n > 4 ? 4 : n}`;
  });
}

/** Embeds the public sanitiser allows (src/lib/content/html.ts EMBED_HOSTS). */
const EMBED_HOSTS = ["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "player.vimeo.com", "www.google.com"];

/** Turns a pasted video/map link into an embeddable address, or null if it isn't allowed. */
export function toEmbedUrl(raw: string): string | null {
  const text = raw.trim();
  const fromIframe = /<iframe[^>]*\ssrc=["']([^"']+)["']/i.exec(text)?.[1];
  let url: URL;
  try {
    url = new URL(fromIframe ?? text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const yt = url.hostname.replace(/^www\.|^m\./, "") === "youtube.com" && url.pathname === "/watch" ? url.searchParams.get("v") : url.hostname === "youtu.be" ? url.pathname.slice(1) : null;
  if (yt) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}`;
  const vimeo = url.hostname === "vimeo.com" ? url.pathname.split("/")[1] : null;
  if (vimeo && /^\d+$/.test(vimeo)) return `https://player.vimeo.com/video/${vimeo}`;
  if (url.hostname === "www.google.com" && !url.pathname.startsWith("/maps/embed")) return null;
  return EMBED_HOSTS.includes(url.hostname) ? url.toString() : null;
}

const Iframe = Node.create({
  name: "iframe",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      width: { default: "600" },
      height: { default: "450" },
      title: { default: null },
      allowfullscreen: {
        default: true,
        parseHTML: (el) => el.hasAttribute("allowfullscreen"),
        renderHTML: (a) => (a.allowfullscreen ? { allowfullscreen: "" } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: "iframe[src]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["iframe", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("div");
      dom.className = "cms-rte-embed";
      const label = document.createElement("strong");
      label.textContent = "Embedded content";
      const src = document.createElement("span");
      src.textContent = String(node.attrs.src ?? "");
      dom.append(label, src);
      return { dom };
    };
  },
});

const RichImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: { default: null },
      height: { default: null },
      loading: { default: "lazy" },
      "data-legacy-src": { default: null },
    };
  },
}).configure({ inline: false, allowBase64: false });

/** Structures the visual editor keeps; anything else is a reason to open in HTML view. */
const COUNTED = ["iframe", "img", "table", "details", "figcaption", "blockquote"];

function lossOf(original: string, rendered: string): string[] {
  const lost: string[] = [];
  for (const tag of COUNTED) {
    const n = (html: string) => (html.match(new RegExp(`<${tag}[\\s>]`, "gi")) ?? []).length;
    if (n(rendered) < n(original)) lost.push(`<${tag}>`);
  }
  const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, "").length;
  if (text(rendered) < text(original) * 0.98) lost.push("some text");
  return lost;
}

type Pop = null | "link" | "embed";

export function RichEditor({ initialHtml, onChange, placeholder }: { initialHtml: string; onChange: (html: string) => void; placeholder?: string }) {
  const [source, setSource] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pop, setPop] = useState<Pop>(null);
  const [popValue, setPopValue] = useState("");
  const [newTab, setNewTab] = useState(false);
  const [picker, setPicker] = useState<null | "insert" | "replace">(null);
  const checked = useRef(false);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", HTMLAttributes: { rel: null, target: null } },
      }),
      RichImage,
      TableKit.configure({ table: { resizable: false } }),
      Iframe,
    ],
    [],
  );

  const editor = useEditor({
    extensions,
    content: normalizeHeadings(initialHtml),
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: { transformPastedHTML: normalizeHeadings, attributes: { class: "post-body", "aria-label": "Article body", "data-placeholder": placeholder ?? "" } },
    onUpdate: ({ editor: e }) => onChangeRef.current(e.getHTML()),
    // If the visual editor can't hold this body exactly, open the HTML view so nothing is lost.
    onCreate: ({ editor: e }) => {
      if (checked.current || !initialHtml.trim()) return;
      checked.current = true;
      const lost = lossOf(normalizeHeadings(initialHtml), e.getHTML());
      if (lost.length) {
        setSource(initialHtml);
        setNotice(
          `This text contains formatting the visual editor can't show (${lost.join(", ")}). It opened in HTML view so nothing is lost. Switching to the visual editor will simplify it.`,
        );
      }
    },
  });

  if (!editor) return <div className="cms-rte cms-rte-content">Loading editor…</div>;

  const blockValue = editor.isActive("heading", { level: 2 }) ? "h2" : editor.isActive("heading", { level: 3 }) ? "h3" : editor.isActive("heading", { level: 4 }) ? "h4" : "p";
  const setBlock = (v: string) => {
    const chain = editor.chain().focus();
    if (v === "p") chain.setParagraph().run();
    else chain.setHeading({ level: Number(v.slice(1)) as 2 | 3 | 4 }).run();
  };

  const openLink = () => {
    const attrs = editor.getAttributes("link");
    setPopValue(attrs.href ?? "");
    setNewTab(attrs.target === "_blank");
    setPop(pop === "link" ? null : "link");
  };
  const applyLink = () => {
    const href = popValue.trim();
    if (!href) editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else {
      const safe = /^(https?:|mailto:|tel:|\/|#)/i.test(href) ? href : `https://${href}`;
      editor.chain().focus().extendMarkRange("link").setLink({ href: safe, target: newTab ? "_blank" : null, rel: newTab ? "noopener" : null } as never).run();
    }
    setPop(null);
  };
  const applyEmbed = () => {
    const src = toEmbedUrl(popValue);
    if (!src) {
      setNotice("That link can't be embedded. Use a YouTube, Vimeo or Google Maps embed link.");
      return;
    }
    editor.chain().focus().insertContent({ type: "iframe", attrs: { src } }).run();
    setNotice(null);
    setPop(null);
  };

  const toggleSource = () => {
    if (source === null) {
      setSource(editor.getHTML());
    } else {
      editor.commands.setContent(normalizeHeadings(source), { emitUpdate: true });
      onChangeRef.current(editor.getHTML());
      setSource(null);
      setNotice(null);
    }
  };

  const imageAttrs = editor.isActive("image") ? editor.getAttributes("image") : null;
  const inTable = editor.isActive("table");
  const btn = (label: string, title: string, run: () => void, active = false, disabled = false) => (
    <button type="button" title={title} aria-label={title} aria-pressed={active} disabled={disabled || source !== null} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {label}
    </button>
  );

  return (
    <div className="cms-rte">
      <div className="cms-rte-toolbar" role="toolbar" aria-label="Formatting">
        <select value={blockValue} onChange={(e) => setBlock(e.target.value)} aria-label="Text style" disabled={source !== null}>
          <option value="p">Paragraph</option>
          <option value="h2">Heading 2 (H2)</option>
          <option value="h3">Heading 3 (H3)</option>
          <option value="h4">Heading 4 (H4)</option>
        </select>
        {([2, 3, 4] as const).map((level) => (
          <Fragment key={level}>
            {btn(`H${level}`, `Heading ${level} (H${level}). Click again for a paragraph.`, () => editor.chain().focus().toggleHeading({ level }).run(), editor.isActive("heading", { level }))}
          </Fragment>
        ))}
        <span className="cms-rte-sep" />
        {btn("B", "Bold (Ctrl+B)", () => editor.chain().focus().toggleBold().run(), editor.isActive("bold"))}
        {btn("I", "Italic (Ctrl+I)", () => editor.chain().focus().toggleItalic().run(), editor.isActive("italic"))}
        {btn("U", "Underline (Ctrl+U)", () => editor.chain().focus().toggleUnderline().run(), editor.isActive("underline"))}
        {btn("S", "Strikethrough", () => editor.chain().focus().toggleStrike().run(), editor.isActive("strike"))}
        {btn("🔗", "Link (Ctrl+K)", openLink, editor.isActive("link"))}
        <span className="cms-rte-sep" />
        {btn("• List", "Bulleted list", () => editor.chain().focus().toggleBulletList().run(), editor.isActive("bulletList"))}
        {btn("1. List", "Numbered list", () => editor.chain().focus().toggleOrderedList().run(), editor.isActive("orderedList"))}
        {btn("❝ Quote", "Quote", () => editor.chain().focus().toggleBlockquote().run(), editor.isActive("blockquote"))}
        <span className="cms-rte-sep" />
        {btn("Image", "Insert image", () => setPicker("insert"))}
        {btn("Table", "Insert table", () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), false, inTable)}
        {btn("Embed", "Embed video or map", () => {
          setPopValue("");
          setPop(pop === "embed" ? null : "embed");
        })}
        {btn("―", "Divider line", () => editor.chain().focus().setHorizontalRule().run())}
        <span className="cms-rte-sep" />
        {btn("↶", "Undo (Ctrl+Z)", () => editor.chain().focus().undo().run(), false, !editor.can().undo())}
        {btn("↷", "Redo (Ctrl+Shift+Z)", () => editor.chain().focus().redo().run(), false, !editor.can().redo())}
        <span style={{ marginLeft: "auto" }} />
        <button type="button" aria-pressed={source !== null} onClick={toggleSource} title="Edit the HTML directly">
          {source !== null ? "Visual editor" : "HTML"}
        </button>
      </div>

      {pop === "link" && source === null && (
        <div className="cms-pop">
          <input type="url" placeholder="https://… or /article-address/" value={popValue} onChange={(e) => setPopValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyLink())} autoFocus aria-label="Link address" />
          <label className="cms-check">
            <input type="checkbox" checked={newTab} onChange={(e) => setNewTab(e.target.checked)} /> Open in new tab
          </label>
          <button type="button" className="cms-btn cms-btn-sm cms-btn-primary" onClick={applyLink}>
            Apply
          </button>
          {editor.isActive("link") && (
            <button type="button" className="cms-btn cms-btn-sm cms-btn-danger" onClick={() => (editor.chain().focus().extendMarkRange("link").unsetLink().run(), setPop(null))}>
              Remove link
            </button>
          )}
        </div>
      )}
      {pop === "embed" && source === null && (
        <div className="cms-pop">
          <input type="url" placeholder="Paste a YouTube, Vimeo or Google Maps embed link" value={popValue} onChange={(e) => setPopValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyEmbed())} autoFocus aria-label="Embed link" />
          <button type="button" className="cms-btn cms-btn-sm cms-btn-primary" onClick={applyEmbed}>
            Embed
          </button>
        </div>
      )}
      {imageAttrs && source === null && (
        <div className="cms-rte-sub">
          <label className="cms-check" style={{ alignItems: "center", flex: "1 1 18rem" }}>
            Alt text
            <input
              type="text"
              value={imageAttrs.alt ?? ""}
              placeholder="Describe the image for readers who can't see it"
              onChange={(e) => editor.chain().updateAttributes("image", { alt: e.target.value }).run()}
            />
          </label>
          <button type="button" onClick={() => setPicker("replace")}>
            Replace
          </button>
          <button type="button" onClick={() => editor.chain().focus().deleteSelection().run()}>
            Remove image
          </button>
        </div>
      )}
      {inTable && source === null && (
        <div className="cms-rte-sub" aria-label="Table">
          <strong style={{ marginRight: "0.4rem" }}>Table:</strong>
          <button type="button" onClick={() => editor.chain().focus().addRowBefore().run()}>Row above</button>
          <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()}>Row below</button>
          <button type="button" onClick={() => editor.chain().focus().addColumnBefore().run()}>Column left</button>
          <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}>Column right</button>
          <button type="button" onClick={() => editor.chain().focus().deleteRow().run()}>Delete row</button>
          <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()}>Delete column</button>
          <button type="button" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>Header row</button>
          <button type="button" onClick={() => editor.chain().focus().mergeOrSplit().run()}>Merge/split</button>
          <button type="button" onClick={() => editor.chain().focus().deleteTable().run()}>Delete table</button>
        </div>
      )}
      {notice && (
        <p className="cms-notice" data-tone="warn" style={{ borderRadius: 0, borderWidth: "0 0 1px" }}>
          {notice}
        </p>
      )}

      {source !== null ? (
        <textarea
          className="cms-code cms-rte-source"
          value={source}
          spellCheck={false}
          aria-label="HTML source"
          onChange={(e) => {
            setSource(e.target.value);
            onChangeRef.current(e.target.value);
          }}
        />
      ) : (
        <div className="cms-rte-content" onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && (e.preventDefault(), openLink())}>
          <EditorContent editor={editor} />
        </div>
      )}

      <MediaPicker
        open={picker !== null}
        onClose={() => setPicker(null)}
        onPick={(m) => {
          const attrs = { src: m.url, alt: m.alt || "", width: m.width, height: m.height };
          insertImage(editor, attrs, picker === "replace");
          setPicker(null);
        }}
      />
    </div>
  );
}

function insertImage(editor: Editor, attrs: { src: string; alt: string; width: number | null; height: number | null }, replace: boolean) {
  if (replace && editor.isActive("image")) editor.chain().focus().updateAttributes("image", { ...attrs, "data-legacy-src": null }).run();
  else editor.chain().focus().setImage(attrs as never).run();
}
