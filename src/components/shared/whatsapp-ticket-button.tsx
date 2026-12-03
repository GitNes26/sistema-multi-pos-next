"use client"

import * as React from "react"
import { AlertCircle, ExternalLink, FileText, Loader2, Phone } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { DialogComponent } from "@/components/ui/dialog"
import { InputGroupField } from "@/components/base/input-group-field"
import { TextareaField } from "@/components/base/textarea-field"
import { WhatsAppIcon } from "@/components/shared/whatsapp-icon"
import { TICKET_MESSAGE_MAX, whatsappNumber, whatsappSendUrl } from "@/lib/pos/ticket-whatsapp"

// Botón «WhatsApp» junto a «Imprimir» en todos los tickets de cliente (POS, ventas, pedidos y
// devoluciones). Abre un diálogo con el teléfono del cliente (editable) y el mensaje con el enlace
// al ticket; «Abrir WhatsApp» abre la app o WhatsApp Web con todo escrito. Donde el equipo permite
// compartir archivos (celulares y algunos navegadores de escritorio), «Enviar PDF» manda el ticket como
// archivo por la hoja de compartir del sistema (ahí se elige WhatsApp y el contacto).

type ShareData = { phone: string; customerName: string | null; companyPhone: string | null; message: string; pdfUrl: string; fileName: string }

/** ¿El navegador puede compartir archivos PDF (Web Share API nivel 2)? */
function canShareFiles(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false
  try {
    return navigator.canShare({ files: [new File([""], "ticket.pdf", { type: "application/pdf" })] })
  } catch {
    return false
  }
}

export function WhatsAppTicketButton({
  kind,
  id,
  label = "WhatsApp",
  variant = "outline",
  size,
  className,
}: {
  kind: "sale" | "return"
  id: string
  label?: string
  variant?: React.ComponentProps<typeof Button>["variant"]
  size?: React.ComponentProps<typeof Button>["size"]
  className?: string
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button type="button" variant={variant} size={size} className={cn("text-[#128C7E] dark:text-[#25D366]", className)} onClick={() => setOpen(true)}>
        <WhatsAppIcon className="size-4" /> {label}
      </Button>
      {open && <WhatsAppTicketDialog kind={kind} id={id} onClose={() => setOpen(false)} />}
    </>
  )
}

function WhatsAppTicketDialog({ kind, id, onClose }: { kind: "sale" | "return"; id: string; onClose: () => void }) {
  const [data, setData] = React.useState<ShareData | null>(null)
  const [loadError, setLoadError] = React.useState<string>()
  const [phone, setPhone] = React.useState("")
  const [message, setMessage] = React.useState("")
  const [phoneError, setPhoneError] = React.useState<string>()
  const [shareFiles, setShareFiles] = React.useState(false)
  const [sharing, setSharing] = React.useState(false)
  React.useEffect(() => setShareFiles(canShareFiles()), [])

  const sharePdf = async () => {
    if (!data) return
    setSharing(true)
    try {
      const res = await fetch(data.pdfUrl, { credentials: "omit" })
      if (!res.ok) throw new Error("No se pudo descargar el ticket")
      const file = new File([await res.blob()], data.fileName, { type: "application/pdf" })
      // El texto sin el enlace (el archivo ya es el ticket); algunas apps solo toman el archivo.
      const text = message.replace(data.pdfUrl, "").replace(/\n{3,}/g, "\n\n").trim()
      await navigator.share({ files: [file], text })
      onClose()
    } catch (err) {
      // Cancelar la hoja de compartir no es un error.
      if (!(err instanceof DOMException && err.name === "AbortError")) toast.error(err instanceof Error ? err.message : "No se pudo compartir el PDF")
    } finally {
      setSharing(false)
    }
  }

  React.useEffect(() => {
    const controller = new AbortController()
    const url = kind === "sale" ? `/api/pos/ticket/${id}/whatsapp` : `/api/sales/returns/${id}/ticket/whatsapp`
    fetch(url, { signal: controller.signal })
      .then(async (r) => {
        const j = await r.json()
        if (!r.ok || !j.ok) throw new Error(j.error ?? "No se pudo preparar el mensaje")
        setData(j)
        setPhone(j.phone ?? "")
        setMessage(j.message ?? "")
      })
      .catch((err) => {
        if (!controller.signal.aborted) setLoadError(err instanceof Error ? err.message : "No se pudo preparar el mensaje")
      })
    return () => controller.abort()
  }, [kind, id])

  const send = () => {
    if (!whatsappNumber(phone)) {
      setPhoneError("Captura un número de 10 dígitos (o con lada de país)")
      document.getElementById("whatsapp-ticket-phone")?.focus()
      return
    }
    // Pestaña nueva: en celular abre la app de WhatsApp; en computadora, WhatsApp Web o la app de escritorio.
    window.open(whatsappSendUrl(phone, message), "_blank", "noopener,noreferrer")
    onClose()
  }

  return (
    <DialogComponent
      open
      onOpenChange={(v) => !v && onClose()}
      size="md"
      icon={<WhatsAppIcon className="size-5 text-[#128C7E] dark:text-[#25D366]" />}
      title="Enviar ticket por WhatsApp"
      description={data?.customerName ? `Para ${data.customerName}. Puedes cambiar el número si va a otra persona.` : "Escribe el número de quien recibirá el ticket."}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          {shareFiles && (
            <Button variant="outline" onClick={() => void sharePdf()} disabled={!data || sharing}>
              {sharing ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />} Enviar PDF
            </Button>
          )}
          <Button onClick={send} disabled={!data} className="bg-[#25D366] text-white hover:bg-[#1ebe5b]">
            <WhatsAppIcon className="size-4" /> Abrir WhatsApp
            <ExternalLink className="size-3.5 opacity-80" />
          </Button>
        </>
      }
    >
      {loadError ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {loadError}
        </p>
      ) : !data ? (
        <div className="flex justify-center py-10">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
        >
          <InputGroupField
            id="whatsapp-ticket-phone"
            label="Teléfono / WhatsApp del cliente"
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="10 dígitos"
            leftIcon={<Phone className="size-4" />}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value.replace(/[^\d+\s()-]/g, "").slice(0, 20))
              setPhoneError(undefined)
            }}
            error={phoneError}
          />
          <TextareaField
            id="whatsapp-ticket-message"
            label="Mensaje"
            rows={8}
            maxLength={TICKET_MESSAGE_MAX + 300}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            hint="Ya incluye el enlace al ticket en PDF. Puedes ajustarlo solo para este envío."
          />
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            Se envía desde la cuenta de WhatsApp abierta en este equipo
            {data.companyPhone ? <> (la del negocio: <b className="text-foreground">{data.companyPhone}</b>)</> : " (registra el WhatsApp del negocio en Datos de la empresa)"}
            . WhatsApp se abre con el mensaje listo; solo toca «Enviar».
            {shareFiles && " «Enviar PDF» manda el ticket como archivo: en la lista elige WhatsApp y el contacto."}
          </p>
        </form>
      )}
    </DialogComponent>
  )
}
