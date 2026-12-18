// Arc Rich Text Editor · https://uiarc.dev/r/rich-text-editor.json
// Tiptap owns document structure, paste, character limits and history. The Arc selection
// toolbar stays docked at the start of the passage when there is no text selected.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { EditorContent, useEditorState, type Editor } from '@tiptap/react'
import { Bold, Italic, List, ListOrdered, Redo2, Undo2 } from 'lucide-react'
import { motion } from 'motion/react'
import { motionTokens } from './motion-tokens'
import useReducedMotion from './use-reduced-motion'
import styles from './rich-text-editor.module.css'

function ToolButton({
  label,
  pressed,
  shortcut,
  disabled,
  onPress,
  children,
}: {
  label: string
  pressed?: boolean
  shortcut: string
  disabled?: boolean
  onPress: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={styles.tool}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      title={`${label} (${shortcut})`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
    >
      {children}
    </button>
  )
}

const icon = { size: 16, 'aria-hidden': true } as const
const dock = { x: 0, y: 0, floating: false }

export function RichTextEditor({ editor }: { editor: Editor }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const [bar, setBar] = useState(dock)
  const formats = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      bullets: editor.isActive('bulletList'),
      ordered: editor.isActive('orderedList'),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    }),
  })

  useLayoutEffect(() => {
    const root = rootRef.current!
    const toolbar = toolbarRef.current!
    const surface = editor.view.dom
    let frame = 0
    let dragging = false
    function sync() {
      if (toolbar.contains(document.activeElement)) return
      const selection = window.getSelection()
      if (
        !selection?.rangeCount ||
        selection.isCollapsed ||
        dragging ||
        !surface.contains(selection.anchorNode) ||
        !surface.contains(selection.focusNode)
      ) {
        setBar(dock)
        return
      }
      const range = selection.getRangeAt(0)
      const whole = range.getBoundingClientRect()
      const first = range.getClientRects()[0] ?? whole
      const box = root.getBoundingClientRect()
      const clip = surface.getBoundingClientRect()
      const width = toolbar.offsetWidth
      const height = toolbar.offsetHeight
      if (whole.bottom < clip.top || first.top > clip.bottom) {
        setBar(dock)
        return
      }
      // Prefer the first line. When the selection is at the top, the toolbar stays in its slot.
      const x = Math.max(
        0,
        Math.min(whole.left + (whole.width - width) / 2 - box.left, root.offsetWidth - width),
      )
      const y = first.top - box.top - height - 8
      setBar(y < height ? dock : { x, y, floating: true })
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(sync)
    }
    const down = () => {
      dragging = true
      setBar(dock)
    }
    const up = () => {
      dragging = false
      schedule()
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(root)
    document.addEventListener('selectionchange', schedule)
    surface.addEventListener('pointerdown', down)
    surface.addEventListener('scroll', schedule)
    document.addEventListener('pointerup', up)
    document.addEventListener('pointercancel', up)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('selectionchange', schedule)
      surface.removeEventListener('pointerdown', down)
      surface.removeEventListener('scroll', schedule)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', up)
    }
  }, [editor])

  function onKeyDown(event: KeyboardEvent) {
    const toolbar = toolbarRef.current!
    const buttons = Array.from(toolbar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    if (event.altKey && event.key === 'F10') {
      event.preventDefault()
      buttons[0]?.focus()
      return
    }
    if (!toolbar.contains(document.activeElement)) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
      buttons[(at + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      editor.commands.focus()
    }
  }

  return (
    <div className={styles.root} ref={rootRef} onKeyDown={onKeyDown}>
      <motion.div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Formatação do trecho"
        className={styles.toolbar}
        data-floating={bar.floating || undefined}
        initial={false}
        animate={{ x: bar.x, y: bar.y }}
        transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
      >
        <ToolButton
          label="Negrito"
          pressed={formats.bold}
          shortcut="⌘B"
          onPress={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold {...icon} />
        </ToolButton>
        <ToolButton
          label="Itálico"
          pressed={formats.italic}
          shortcut="⌘I"
          onPress={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic {...icon} />
        </ToolButton>
        <span className={styles.divider} />
        <ToolButton
          label="Lista com marcadores"
          pressed={formats.bullets}
          shortcut="⌘⇧8"
          onPress={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List {...icon} />
        </ToolButton>
        <ToolButton
          label="Lista numerada"
          pressed={formats.ordered}
          shortcut="⌘⇧7"
          onPress={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered {...icon} />
        </ToolButton>
        <span className={styles.divider} />
        <ToolButton
          label="Desfazer"
          disabled={!formats.undo}
          shortcut="⌘Z"
          onPress={() => editor.chain().focus().undo().run()}
        >
          <Undo2 {...icon} />
        </ToolButton>
        <ToolButton
          label="Refazer"
          disabled={!formats.redo}
          shortcut="⌘⇧Z"
          onPress={() => editor.chain().focus().redo().run()}
        >
          <Redo2 {...icon} />
        </ToolButton>
      </motion.div>
      <EditorContent className={styles.editor} editor={editor} />
    </div>
  )
}
