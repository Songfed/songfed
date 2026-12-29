/** "@name@server" or a link: something another server can be asked about. */
export const looksRemote = (q: string) =>
  /^@?[\w.-]+@[\w-]+(\.[\w-]+)+(:\d+)?$/.test(q) || (/^https?:\/\//.test(q) && URL.canParse(q));
