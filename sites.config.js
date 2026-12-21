// Everything that differs between the three websites.
// A value of null is still to be provided. The page then shows "To be provided".
export const live = false; // true lets search engines list the sites

export const sites = {
  com: { url: 'https://fingalogy.com', port: 4174 },
  ie: {
    url: 'https://fingalogy.ie', port: 4175, lang: 'en-IE',
    place: 'Ireland', company: 'Fingalogy Ireland', country: 'IE',
    street: '54/56 Main Street', town: 'Swords, Co. Dublin', postcode: 'K67 C7W4',
    phone: null, email: null,
    reportEndpoint: null, // address that receives the fault report form as JSON
  },
  uk: {
    url: 'https://fingalogy.co.uk', port: 4176, lang: 'en-GB',
    place: 'UK', company: 'Fingalogy UK', country: 'GB',
    street: 'Unit 7, Centrepoint, 65 Montrose Avenue', town: 'Glasgow, Scotland', postcode: 'G52 4LZ',
    phone: null, email: null,
    reportEndpoint: null,
  },
};
