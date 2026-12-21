// Everything that differs between the three websites.
// A value of null is still to be provided. The page then shows "To be provided".
export const live = false; // true lets search engines list the sites
export const privacyApproved = false; // true removes the draft mark from the privacy notice

export const sites = {
  com: { url: 'https://fingalogy.com', testUrl: 'https://fingalogy-com.web.app', port: 4174 },
  ie: {
    url: 'https://fingalogy.ie', testUrl: 'https://fingalogy-ie.web.app', port: 4175, lang: 'en-IE',
    place: 'Ireland', company: 'Fingalogy Ireland', country: 'IE',
    street: '54/56 Main Street', town: 'Swords, Co. Dublin', postcode: 'K67 C7W4',
    phone: '+353 83 010 6688', email: 'info@fingalogy.ie',
    reportEndpoint: null, // address that receives the form as JSON. Until it is set, the form opens the visitor's email app
  },
  uk: {
    url: 'https://fingalogy.co.uk', testUrl: 'https://fingalogy-uk.web.app', port: 4176, lang: 'en-GB',
    place: 'UK', company: 'Fingalogy UK', country: 'GB',
    street: 'Unit 7, Centrepoint, 65 Montrose Avenue', town: 'Glasgow, Scotland', postcode: 'G52 4LZ',
    phone: '+44 7747 431837', email: 'info@fingalogy.ie',
    reportEndpoint: null,
  },
};
