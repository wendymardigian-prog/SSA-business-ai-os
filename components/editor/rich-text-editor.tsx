"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { EditorContent, Node, mergeAttributes, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading1, Heading2, Heading3, Italic, Link2, List, ListOrdered, Underline as UnderlineIcon, Unlink } from "lucide-react";
import { EmojiButton } from "@/components/ui/emoji-picker";
import { VariableMenu, variableName, type VariableOption } from "./variable-menu";
import { bodyToEditorHtml, editorHtmlToBody, normalizeLink } from "@/lib/editor/email-body";
import { appendQueryParam, cleanParamName, insertAt } from "@/lib/editor/link-params";
import { Tip } from "@/components/ui/tooltip";
import { SystemLinkPicker, useSystemLinkTargets, type SystemLinkPick } from "./system-link-picker";
import { SystemLinksSummary } from "./system-links-summary";
import { replaceSystemLinkText, systemLinkRanges } from "./system-link-ranges";
import {
  describeSystemLink,
  formLinkHref,
  publicFormSlug,
  systemLinksInHtml,
  type EventPrefillField,
  type SystemLinkForm,
  type SystemLinkTargets,
} from "@/lib/editor/system-links";

/**
 * Editor de texto con formato para el cuerpo de un email (y, mas adelante, el
 * texto de un contrato). Negrita, cursiva, subrayado, titulos (H1 a H3), listas,
 * enlaces, emojis y variables como fichas.
 *
 * - Guarda HTML en el mismo campo de siempre; un texto plano viejo se abre como
 *   parrafos (`bodyToEditorHtml`). Lo que sale pasa igual por la lista blanca
 *   de `lib/email/html.ts` al enviar: este editor no es la defensa.
 * - Una variable es una FICHA indivisible: el formato (negrita, enlace) puede
 *   envolverla pero no partirla, asi `{{contact.first_name}}` no se rompe.
 * - Mientras se escribe, el formato queda activo (negrita, por ejemplo) hasta
 *   que se apaga: es el comportamiento de ProseMirror.
 */

const VariableChip = Node.create({
  name: "variable",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      name: {
        default: "",
        parseHTML: (el: HTMLElement) => el.getAttribute("data-variable") ?? "",
        renderHTML: (attrs: { name?: string }) => ({ "data-variable": attrs.name ?? "" }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-variable]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), `{{${node.attrs.name}}}`];
  },
  renderText({ node }) {
    return `{{${node.attrs.name}}}`;
  },
});

/**
 * Cómo se guarda lo que escribe la persona. Sin esto, HTML (el cuerpo de un email). El contrato guarda Markdown
 * acotado (`lib/forms/contract/editor-markdown.ts`): abre el texto como documento y lo vuelve a armar al cambiar.
 */
export interface RichTextFormat {
  load: (value: string) => JSONContent;
  save: (doc: JSONContent) => string;
  /**
   * Un texto plano pegado (sin HTML en el portapapeles) que este formato sabe leer: devuelve el documento a meter, o
   * null para pegarlo como siempre. La comunidad lo usa para que un Markdown copiado de Claude se pegue con formato.
   */
  pasteText?: (text: string) => JSONContent | null;
  /**
   * Probar `pasteText` aunque el portapapeles traiga HTML. Un Markdown copiado de una vista ya dibujada trae HTML que
   * pierde los saltos de línea simples (los convierte en espacios); su texto plano los conserva.
   */
  pasteTextOverHtml?: boolean;
}

export interface RichTextEditorApi {
  /** Mete un texto (un recurso de la banca, por ejemplo) donde esta el cursor. */
  insertText: (text: string) => void;
}

export function RichTextEditor({
  id,
  value,
  onChange,
  label,
  variables,
  disabled = false,
  minHeight = 160,
  extraToolbar,
  format,
  underline = true,
  emoji = true,
  systemLinks,
}: {
  id: string;
  value: string;
  onChange: (body: string) => void;
  /** El nombre accesible del campo. */
  label: string;
  /** Las variables que se pueden insertar como ficha (la clave sola, o la clave con su nombre para la persona). */
  variables?: readonly VariableOption[];
  disabled?: boolean;
  minHeight?: number;
  extraToolbar?: (api: RichTextEditorApi) => ReactNode;
  format?: RichTextFormat;
  /** El botón de subrayado (el Markdown del contrato no lo tiene). */
  underline?: boolean;
  /** El selector de emojis (el PDF del contrato no los puede escribir). */
  emoji?: boolean;
  /**
   * «Elegir del sistema» en el enlace: un formulario (su link personal) o una agenda. `eventFields` son los datos de la
   * persona que viajan en el link de una agenda (los que el envío sabe completar). Sin esto, el enlace es como siempre.
   */
  systemLinks?: { eventFields: readonly EventPrefillField[] };
}) {
  const lastEmitted = useRef<string>(value);
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        code: false,
        codeBlock: false,
        strike: false,
        horizontalRule: false,
        blockquote: false,
        link: { openOnClick: false, autolink: true, HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" } },
        ...(underline ? {} : { underline: false as const }),
      }),
      VariableChip,
    ],
    content: format ? format.load(value) : bodyToEditorHtml(value),
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        class: "rich-text-body focus:outline-none",
        style: `min-height:${minHeight}px`,
      },
      handlePaste: (_view, event) => {
        const data = event.clipboardData;
        if (!format?.pasteText || !data || (data.getData("text/html") && !format.pasteTextOverHtml)) return false;
        const doc = format.pasteText(data.getData("text/plain"));
        if (!doc?.content?.length || !editorRef.current) return false;
        editorRef.current.chain().focus().insertContent(doc.content).run();
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const next = format ? format.save(ed.getJSON()) : editorHtmlToBody(ed.getHTML());
      lastEmitted.current = next;
      onChange(next);
    },
  });

  // Un cambio que viene de afuera (deshacer del arbol, otro paso) se refleja;
  // lo que el propio editor acaba de emitir no se vuelve a escribir.
  useEffect(() => {
    if (!editor) return;
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(format ? format.load(value) : bodyToEditorHtml(value), { emitUpdate: false });
  }, [value, editor, format]);

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [disabled, editor]);

  // «Links de este mensaje» (solo donde se ofrece «Elegir del sistema»): la lista de formularios se pide si hay links.
  const linkTargets = useSystemLinkTargets(!!systemLinks && /href=|form_link\./.test(value));
  // La barra deja acá cómo abrir «Elegir del sistema» sobre el link seleccionado (lo usa «Elegir otro» de la lista).
  const toolbarControl = useRef<ToolbarControl | null>(null);

  if (!editor) {
    return <div className="rounded-lg border border-input bg-background" style={{ minHeight: minHeight + 40 }} aria-busy="true" />;
  }

  const api: RichTextEditorApi = {
    insertText: (text) => editor.chain().focus().insertContent(text).run(),
  };

  const summaryLinks = systemLinks ? systemLinksInHtml(editor.getHTML(), linkTargets) : [];
  /** El rango en el documento del link número `index` de la lista (mismo orden y mismo filtro que `systemLinksInHtml`). */
  const summaryRange = (index: number) => systemLinkRanges(editor, linkTargets)[index] ?? null;
  const useCurrentName = (index: number) => {
    const range = summaryRange(index);
    const name = summaryLinks[index]?.description.form?.name;
    if (!range || !name) return;
    replaceSystemLinkText(editor, range, name);
  };
  const pickOther = (index: number) => {
    const range = summaryRange(index);
    if (!range) return;
    editor.chain().focus().setTextSelection({ from: range.from, to: range.to }).run();
    toolbarControl.current?.openPicker();
  };

  return (
    <div className="rounded-lg border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
      <Toolbar
        editor={editor}
        variables={variables}
        disabled={disabled}
        extra={extraToolbar?.(api)}
        underline={underline}
        emoji={emoji}
        systemLinks={systemLinks}
        linkTargets={linkTargets}
        controlRef={toolbarControl}
      />
      <div
        className={`px-3 py-2 text-sm [&_.rich-text-body_h1]:mb-2 [&_.rich-text-body_h1]:text-xl [&_.rich-text-body_h1]:font-bold [&_.rich-text-body_h2]:mb-2 [&_.rich-text-body_h2]:text-lg [&_.rich-text-body_h2]:font-bold [&_.rich-text-body_h3]:mb-1.5 [&_.rich-text-body_h3]:text-base [&_.rich-text-body_h3]:font-bold [&_.rich-text-body_p]:mb-2 [&_.rich-text-body_ul]:mb-2 [&_.rich-text-body_ul]:list-disc [&_.rich-text-body_ul]:pl-6 [&_.rich-text-body_ol]:mb-2 [&_.rich-text-body_ol]:list-decimal [&_.rich-text-body_ol]:pl-6 [&_.rich-text-body_a]:text-blue-600 [&_.rich-text-body_a]:underline [&_[data-variable]]:rounded [&_[data-variable]]:bg-muted [&_[data-variable]]:px-1 [&_[data-variable]]:font-mono [&_[data-variable]]:text-xs ${
          disabled ? "opacity-70" : ""
        }`}
      >
        <EditorContent editor={editor} />
      </div>
      {summaryLinks.length > 0 && (
        <div className="border-t border-input px-2 pb-2">
          <SystemLinksSummary links={summaryLinks} mode="html" disabled={disabled} onUseCurrentName={useCurrentName} onPickOther={pickOther} />
        </div>
      )}
    </div>
  );
}


interface ToolbarControl {
  openPicker: () => void;
}

function ToolButton({
  label,
  active,
  onClick,
  disabled,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tip asChild content={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active ?? false}
        disabled={disabled}
        // mouseDown no pierde la seleccion del editor.
        onMouseDown={(event) => event.preventDefault()}
        onClick={onClick}
        className={`flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50 ${
          active ? "bg-accent text-foreground" : ""
        }`}
      >
        {children}
      </button>
    </Tip>
  );
}

function Toolbar({
  editor,
  variables,
  disabled,
  extra,
  underline,
  emoji,
  systemLinks,
  linkTargets,
  controlRef,
}: {
  editor: Editor;
  variables?: readonly VariableOption[];
  disabled: boolean;
  extra?: ReactNode;
  underline: boolean;
  emoji: boolean;
  systemLinks?: { eventFields: readonly EventPrefillField[] };
  /** La lista de formularios y agendas, para nombrar el destino con el nombre de hoy (null mientras no está). */
  linkTargets: SystemLinkTargets | null;
  /** Donde la barra deja `openPicker`, para que la lista de links pida «Elegir otro». */
  controlRef: { current: ToolbarControl | null };
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [linkError, setLinkError] = useState(false);
  const [paramOpen, setParamOpen] = useState(false);
  const [paramName, setParamName] = useState("");
  const [paramVariable, setParamVariable] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const linkInput = useRef<HTMLTextAreaElement | null>(null);
  // Dónde estaba el cursor en el campo del enlace (el menú de variables le saca el foco al elegir).
  const linkCaret = useRef<{ start: number | null; end: number | null }>({ start: null, end: null });
  const [, force] = useState(0);

  // Que la barra refleje donde esta el cursor (negrita activa, etc.).
  useEffect(() => {
    const rerender = () => force((n) => n + 1);
    editor.on("selectionUpdate", rerender);
    editor.on("transaction", rerender);
    return () => {
      editor.off("selectionUpdate", rerender);
      editor.off("transaction", rerender);
    };
  }, [editor]);

  const run = (fn: () => void) => () => {
    if (!disabled) fn();
  };

  const openLink = () => {
    setLinkValue((editor.getAttributes("link").href as string | undefined) ?? "");
    setLinkError(false);
    setParamOpen(false);
    setPickerOpen(false);
    linkCaret.current = { start: null, end: null };
    setLinkOpen(true);
  };

  const rememberCaret = () => {
    const el = linkInput.current;
    if (el) linkCaret.current = { start: el.selectionStart, end: el.selectionEnd };
  };

  /** Suma la variable donde estaba el cursor (sin cursor, al final), sin borrar la dirección. */
  const insertLinkVariable = (name: string) => {
    const { value, caret } = insertAt(linkValue, `{{${name}}}`, linkCaret.current.start, linkCaret.current.end);
    setLinkValue(value);
    setLinkError(false);
    linkCaret.current = { start: caret, end: caret };
    requestAnimationFrame(() => {
      const el = linkInput.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  };

  const addParam = () => {
    const name = cleanParamName(paramName);
    if (!name || !paramVariable) return;
    setLinkValue(appendQueryParam(linkValue, name, `{{${paramVariable}}}`));
    setLinkError(false);
    setParamOpen(false);
    setParamName("");
    setParamVariable("");
    linkCaret.current = { start: null, end: null };
  };

  /** Un destino de «Elegir del sistema»: sobre el texto seleccionado, o (sin selección) con el nombre como texto. */
  const pickSystemLink = (pick: SystemLinkPick) => {
    if (editor.state.selection.empty && !editor.isActive("link")) {
      editor.chain().focus().insertContent({ type: "text", text: pick.text, marks: [{ type: "link", attrs: { href: pick.href } }] }).run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: pick.href }).run();
    }
    setPickerOpen(false);
    setLinkOpen(false);
  };

  // El destino con el nombre de HOY: la lista la pide el editor cuando el mensaje tiene links (`useSystemLinkTargets`).
  const linkDescription = linkOpen && linkValue ? describeSystemLink(linkValue, linkTargets) : null;

  // Un link PÚBLICO a un formulario de este negocio pegado a mano (`…/f/<slug>`): no sabe quién es la persona. Se avisa y
  // se ofrece cambiarlo por el link personal.
  const pastedFormSlug = linkOpen && systemLinks ? publicFormSlug(linkValue) : null;
  const publicForm = pastedFormSlug ? (linkTargets?.forms.find((f) => f.slug.toLowerCase() === pastedFormSlug) ?? null) : null;

  // «Elegir otro» desde la lista de links: abre el enlace seleccionado con el selector a la vista.
  useEffect(() => {
    controlRef.current = {
      openPicker: () => {
        if (!systemLinks || disabled) return;
        openLink();
        setPickerOpen(true);
      },
    };
  });

  const applyPersonalLink = (form: SystemLinkForm) => {
    setLinkValue(formLinkHref(form.slug));
    setLinkError(false);
    linkCaret.current = { start: null, end: null };
    requestAnimationFrame(() => linkInput.current?.focus());
  };

  const applyLink = () => {
    const href = normalizeLink(linkValue);
    if (!href) {
      setLinkError(true);
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLinkOpen(false);
  };

  return (
    <div role="toolbar" aria-label="Formato del texto" className="border-b border-input px-1.5 py-1">
      <div className="flex flex-wrap items-center gap-0.5">
        <ToolButton label="Negrita" active={editor.isActive("bold")} disabled={disabled} onClick={run(() => editor.chain().focus().toggleBold().run())}>
          <Bold className="h-4 w-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Cursiva" active={editor.isActive("italic")} disabled={disabled} onClick={run(() => editor.chain().focus().toggleItalic().run())}>
          <Italic className="h-4 w-4" aria-hidden />
        </ToolButton>
        {underline && (
          <ToolButton label="Subrayado" active={editor.isActive("underline")} disabled={disabled} onClick={run(() => editor.chain().focus().toggleUnderline().run())}>
            <UnderlineIcon className="h-4 w-4" aria-hidden />
          </ToolButton>
        )}
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <ToolButton label="Título grande" active={editor.isActive("heading", { level: 1 })} disabled={disabled} onClick={run(() => editor.chain().focus().toggleHeading({ level: 1 }).run())}>
          <Heading1 className="h-4 w-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Título mediano" active={editor.isActive("heading", { level: 2 })} disabled={disabled} onClick={run(() => editor.chain().focus().toggleHeading({ level: 2 }).run())}>
          <Heading2 className="h-4 w-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Título chico" active={editor.isActive("heading", { level: 3 })} disabled={disabled} onClick={run(() => editor.chain().focus().toggleHeading({ level: 3 }).run())}>
          <Heading3 className="h-4 w-4" aria-hidden />
        </ToolButton>
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <ToolButton label="Lista con viñetas" active={editor.isActive("bulletList")} disabled={disabled} onClick={run(() => editor.chain().focus().toggleBulletList().run())}>
          <List className="h-4 w-4" aria-hidden />
        </ToolButton>
        <ToolButton label="Lista numerada" active={editor.isActive("orderedList")} disabled={disabled} onClick={run(() => editor.chain().focus().toggleOrderedList().run())}>
          <ListOrdered className="h-4 w-4" aria-hidden />
        </ToolButton>
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <ToolButton label="Enlace" active={editor.isActive("link")} disabled={disabled} onClick={() => {
            if (!disabled) openLink();
          }}>
          <Link2 className="h-4 w-4" aria-hidden />
        </ToolButton>
        {editor.isActive("link") && (
          <ToolButton label="Quitar enlace" disabled={disabled} onClick={run(() => editor.chain().focus().extendMarkRange("link").unsetLink().run())}>
            <Unlink className="h-4 w-4" aria-hidden />
          </ToolButton>
        )}
        {emoji && (
          <EmojiButton
            // El emoji va donde estaba el cursor; el foco se queda en el selector para elegir varios.
            onPick={(picked) => editor.commands.insertContent(picked)}
            focusRef={undefined}
            placement="bottom"
            align="start"
            disabled={disabled}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
          />
        )}
        {variables && variables.length > 0 && (
          <div className="ml-1">
            <VariableMenu variables={variables} disabled={disabled} onPick={(name) => editor.chain().focus().insertContent({ type: "variable", attrs: { name } }).run()} />
          </div>
        )}
        {extra}
      </div>
      {linkOpen && (
        <div className="mt-1 flex flex-wrap items-center gap-1.5 px-1 pb-1">
          <textarea
            ref={linkInput}
            rows={1}
            autoFocus
            value={linkValue}
            onSelect={rememberCaret}
            onKeyUp={rememberCaret}
            onClick={rememberCaret}
            aria-label="Dirección del enlace"
            aria-invalid={linkError}
            placeholder={variables && variables.length > 0 ? "https://…, ana@correo.com o una variable" : "https://… o ana@correo.com"}
            onChange={(event) => {
              // Una dirección es un solo renglón: lo pegado con saltos se junta.
              setLinkValue(event.target.value.replace(/[\r\n]+/g, ""));
              setLinkError(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
              if (event.key === "Escape") {
                event.stopPropagation();
                setLinkOpen(false);
                editor.commands.focus();
              }
            }}
            className="min-h-8 w-full min-w-0 resize-none break-all rounded-md border border-input bg-background px-2 py-1.5 text-xs leading-snug [field-sizing:content]"
          />
          <div className="flex w-full flex-wrap items-center gap-1.5">
            {variables && variables.length > 0 && (
              <VariableMenu variables={variables} onPick={insertLinkVariable} label="Insertar variable en la dirección del enlace" />
            )}
            {systemLinks && (
              <button
                type="button"
                onClick={() => {
                  setPickerOpen((v) => !v);
                  setParamOpen(false);
                }}
                aria-expanded={pickerOpen}
                className="h-8 rounded-md border border-border px-2 text-xs font-medium hover:bg-accent"
              >
                Elegir del sistema
              </button>
            )}
            {variables && variables.length > 0 && !paramOpen && (
              <button type="button" onClick={() => setParamOpen(true)} className="h-8 rounded-md px-2 text-xs text-primary-ink hover:bg-accent">
                Agregar parámetro
              </button>
            )}
            <div className="ml-auto flex items-center gap-1.5">
              <button type="button" onClick={() => setLinkOpen(false)} className="h-8 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent">
                Cancelar
              </button>
              <button type="button" onClick={applyLink} className="h-8 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground">
                Aplicar
              </button>
            </div>
          </div>
          {paramOpen && variables && variables.length > 0 && (
            <div className="w-full space-y-1.5 rounded-md border border-border p-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={paramName}
                  aria-label="Nombre del parámetro"
                  placeholder="Nombre (ej.: email)"
                  onChange={(event) => setParamName(cleanParamName(event.target.value))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addParam();
                    }
                  }}
                  className="h-8 w-32 min-w-0 shrink rounded-md border border-input bg-background px-2 text-xs"
                />
                <span className="text-xs text-muted-foreground" aria-hidden>
                  =
                </span>
                <select
                  aria-label="Variable del parámetro"
                  value={paramVariable}
                  onChange={(event) => setParamVariable(event.target.value)}
                  className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="">Elegí una variable…</option>
                  {variables.map((v) => (
                    <option key={variableName(v)} value={variableName(v)}>
                      {typeof v === "string" ? v : v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={addParam} disabled={!paramName || !paramVariable} className="h-8 rounded-md border border-border px-3 text-xs font-medium hover:bg-accent disabled:opacity-50">
                  Sumar
                </button>
                <button type="button" onClick={() => setParamOpen(false)} className="h-8 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent">
                  Cancelar
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Se suma al final de la dirección (por ejemplo <span className="font-mono">?email=…</span>). Al mandar, el valor se adapta para que la página lo reciba bien.
              </p>
            </div>
          )}
          {linkDescription && !linkDescription.missing && (
            <p className="w-full text-xs text-muted-foreground">
              Destino: <span className="font-medium text-foreground">{linkDescription.label}</span>
            </p>
          )}
          {linkDescription?.missing && (
            <p role="status" className="w-full text-xs text-destructive">
              Destino: <span className="font-medium">{linkDescription.label}</span>. Este link no va a funcionar.{" "}
              {systemLinks && (
                <button type="button" onClick={() => setPickerOpen(true)} className="font-medium underline">
                  Elegir otro
                </button>
              )}
            </p>
          )}
          {publicForm && (
            <div role="status" className="w-full space-y-1.5 rounded-md border border-border bg-muted/40 p-2 text-xs">
              <p className="text-muted-foreground">
                Este es el link público de «<span className="font-medium text-foreground">{publicForm.name}</span>»: no sabe quién es la persona, así que la respuesta no va a quedar unida a su ficha, su servicio ni su venta (lo que se le suma a la dirección, como un id, se ignora).
              </p>
              <button type="button" onClick={() => applyPersonalLink(publicForm)} className="h-8 rounded-md border border-border px-2 text-xs font-medium text-primary-ink hover:bg-accent">
                Usar el link personal
              </button>
            </div>
          )}
          {pickerOpen && systemLinks && <SystemLinkPicker eventFields={systemLinks.eventFields} onPick={pickSystemLink} onClose={() => setPickerOpen(false)} />}
          {linkError && <p role="alert" className="w-full text-xs text-destructive">Ese enlace no es válido. Probá con https://…, un email o una variable.</p>}
        </div>
      )}
    </div>
  );
}
