// Dirección de la página que se comparte, aunque el panel se abra desde otra
export const SITIO = 'https://worldofmiagt.com'

// Tienda física: se muestra al elegir "Recoger en tienda", en el pie de página y en los mensajes de WhatsApp
export const TIENDA = {
  direccion: '5a Avenida 3-60, Santa Elena Barillas, Villa Canales, Guatemala',
  horario: ['Lunes a sábado: 9:00 a. m. a 7:30 p. m.', 'Domingo: 9:00 a. m. a 4:00 p. m.'],
  // Punto exacto: Google Maps no reconoce el número 3-60 y con la dirección escrita solo muestra la avenida
  mapa: 'https://www.google.com/maps/search/?api=1&query=14.4061,-90.5457',
}

// Los mismos datos en el formato que lee Google (se agregan a index.html al construir la página).
// Si cambia el horario o la dirección de arriba, cambiarlos también aquí.
export const tiendaParaGoogle = (sitio) => ({
  '@context': 'https://schema.org',
  '@type': 'Store',
  name: 'World Fragance',
  alternateName: 'World of MIA',
  url: `${sitio}/`,
  image: `${sitio}/logo.jpg`,
  telephone: '+50231158711',
  address: { '@type': 'PostalAddress', streetAddress: '5a Avenida 3-60, Santa Elena Barillas', addressLocality: 'Villa Canales', addressRegion: 'Guatemala', addressCountry: 'GT' },
  hasMap: TIENDA.mapa,
  openingHoursSpecification: [
    { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '09:00', closes: '19:30' },
    { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '09:00', closes: '16:00' },
  ],
  sameAs: ['https://www.instagram.com/world_ofmia__/', 'https://www.tiktok.com/@worldofmia0', 'https://www.facebook.com/people/World-of-MIA/61574806692728/'],
})
