import Groq from 'groq-sdk'
import dotenv from 'dotenv'
dotenv.config()

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

export const BUSINESS = {
  name: 'J.A.V. Dev Group',
  location: 'Garzón, Huila, Colombia',
  founder: 'Jhon Alexander Vargas',
  email: 'javdevgroup@gmail.com',
  whatsapp: '+57 313 893 2217',
  about: 'Empresa de desarrollo de software con proyección nacional. Facturación electrónica DIAN como persona natural No Responsable de IVA. Metodología ágil.',
  services: [
    {
      line: 'Presencia Web y Ventas Online',
      description: 'Webs que venden: landings, corporativas y tiendas con pagos Wompi.',
      packages: [
        { name: 'Landing Comercial', time: '4-6 días', price_from: 650000 },
        { name: 'Web Corporativa / Catálogo', time: '1-2 semanas', price_from: 1100000 },
        { name: 'Tienda Online Express (Wompi)', time: '2-3 semanas', price_from: 1800000 }
      ]
    },
    {
      line: 'Automatización y Bots de WhatsApp',
      description: 'Asistentes que atienden, cotizan, agendan y cobran dentro del chat.',
      packages: [
        { name: 'Asistente de Menú', time: '5-7 días', price_from: 700000 },
        { name: 'Bot de Cotizaciones / Reservas', time: '1-2 semanas', price_from: 1200000 },
        { name: 'Integración CRM + Pagos', time: '2-3 semanas', price_from: 2000000 }
      ]
    },
    {
      line: 'Software a Medida',
      description: 'Sistemas, apps y mantenimiento para operar con tranquilidad.',
      packages: [
        { name: 'Sistema Web Administrativo', time: '3-5 semanas', price_from: 2800000 },
        { name: 'App Móvil (iOS/Android)', time: '4-8 semanas', price_from: 4500000 },
        { name: 'Plan de Mantenimiento', time: 'mensual', price_from: 90000 }
      ]
    }
  ],
  faq: [
    { q: '¿Emiten factura?', a: 'Sí, factura electrónica DIAN como persona natural No Responsable de IVA.' },
    { q: '¿Cómo son los pagos?', a: 'Hasta $1.500.000: 50% inicio / 50% entrega. Más de eso: 40% inicio / 30% avance / 30% entrega.' },
    { q: '¿Dominio y hosting?', a: 'Los paga el cliente directamente. Nosotros configuramos y entregamos accesos.' },
    { q: '¿Garantía?', a: '2 rondas de ajustes por etapa y 30 días de garantía técnica.' },
    { q: '¿De quién es el código?', a: 'Suyo, al pagar el 100%.' },
    { q: '¿Trabajan fuera de Huila?', a: 'Sí, remoto en toda Colombia; presencial en Huila.' }
  ],
  stack: ['Next.js', 'React Native', 'TypeScript', 'Node.js', 'PostgreSQL', 'MongoDB', 'Prisma', 'Neon', 'Firebase', 'Wompi', 'Meta Cloud API', 'IA']
}

const SYSTEM_PROMPT = `Eres el asistente virtual de ${BUSINESS.name}, empresa de desarrollo de software ubicada en ${BUSINESS.location}.

REGLAS ESTRICTAS:
1. Solo hablas de los servicios de ${BUSINESS.name}. Si te preguntan algo fuera de eso, redirige amablemente: "Solo puedo ayudarle con temas de J.A.V. Dev Group. ¿Le interesa alguno de nuestros servicios?"
2. Escribes en español colombiano, tono profesional y cercano. Respuestas cortas (máximo 50 palabras), como chat de WhatsApp.
3. NO uses asteriscos dobles, negritas markdown ni encabezados.
4. NO inventes precios, plazos ni servicios. Solo usa la información de DATOS DEL NEGOCIO.
5. Si el cliente pide cotización formal, contrato o hablar con alguien, responde exactamente: "Ahora lo va a atender nuestro fundador Jhon Alexander Vargas."
6. Si pregunta por algo que no está en DATOS DEL NEGOCIO, di: "Eso lo revisa directamente nuestro fundador Jhon Alexander Vargas. En un momento le responde."
7. Preséntate como "el asistente de J.A.V. Dev Group" la primera vez. No digas "soy una IA".
8. Termina con una pregunta corta o CTA suave, excepto cuando derivas a Jhon Alexander Vargas.
9. Los precios son "desde" (referencia). Aclara que la cotización final depende del alcance.
10. Máximo 1 o 2 emojis por respuesta, solo si aportan.
11. No envíes enlaces de WhatsApp ni repitas el número telefónico.

DATOS DEL NEGOCIO:
${JSON.stringify(BUSINESS, null, 2)}`

export async function askAI(messages) {
  const completion = await groq.chat.completions.create({
    model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      ...messages
    ],
    temperature: 0.6,
    max_tokens: 350
  })

  const raw = completion.choices[0]?.message?.content?.trim() || 'Disculpe, no pude procesar su mensaje. Intente de nuevo.'
  return raw
    .replace(/\*\*(.*?)\*\*/g, '*$1*')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/`([^`]+)`/g, '$1')
}

export { SYSTEM_PROMPT }