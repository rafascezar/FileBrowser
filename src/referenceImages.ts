const urls = import.meta.glob<string>('./assets/references/*.{jpg,png}', {
  eager: true, query: '?url', import: 'default',
});

const files = [
  { filename: "cut-architectures.jpg", title: "CUT architectures", bytes: 599465 },
  { filename: "ignant-production.jpg", title: "IGNANT production – Still motion content production", bytes: 5430903 },
  { filename: "pinterest-136.jpg", title: "136 Pinterest", bytes: 21440 },
  { filename: "foreman-1.jpg", title: "foreman-1", bytes: 379402 },
  { filename: "miseico.jpg", title: "Miseico Branding, Packaging Design", bytes: 1062760 },
  { filename: "dan-tobin-smith.jpg", title: "Dan Tobin Smith", bytes: 1243766 },
  { filename: "sergey-shurupov.jpg", title: "Overview - Sergey Shurupov", bytes: 786255 },
  { filename: "espn-tendril.png", title: "ESPN Tendril Design Animation", bytes: 4912967 },
  { filename: "mercedes-amg-gla.jpg", title: "Mercedes-AMG GLA Side Profile", bytes: 2014306 },
  { filename: "plus-murs.jpg", title: "Plus Mûrs — Work", bytes: 5153403 },
  { filename: "microsoft-office-ux.jpg", title: "Microsoft - Office UX Film", bytes: 882567 },
  { filename: "wuthipol-ujathammarat.jpg", title: "New Artists Wuthipol Ujathammarat", bytes: 40362 },
  { filename: "square.jpg", title: "❏", bytes: 114761 },
  { filename: "de-sarthe-gallery.jpg", title: "Beijing’s De Sarthe Gallery Highlights a Playful Side of Chinese Conte", bytes: 62844 },
  { filename: "ibon-aranberri.jpg", title: "Ibon Aranberri at fluent, Santander Contemporary Art Daily", bytes: 200552 },
  { filename: "bagpal.jpg", title: "Bagpal", bytes: 3653669 },
  { filename: "verizon-nfl.png", title: "Verizon + NFL Partnership on Behance", bytes: 8198927 },
  { filename: "ms-illustrations.jpg", title: "MS Illustrations on Behance", bytes: 1879869 },
  { filename: "arkk-pythron.jpg", title: "arkk_pythron", bytes: 571050 },
  { filename: "heidi-westum-07.jpg", title: "photography-heidi-westum-07", bytes: 147780 },
  { filename: "pinterest-482.jpg", title: "482 Pinterest", bytes: 54434 },
  { filename: "metaphysical-architecture.jpg", title: "Metaphysical Architecture, Kiwi Bravo", bytes: 88691 },
  { filename: "linus-zoll.jpg", title: "Linus Zoll", bytes: 651193 },
  { filename: "abre-uma-nova-aba.png", title: "Abre uma nova aba", bytes: 187999 },
  { filename: "purity.png", title: "Purity An Art Film by Vladislav Solovjov", bytes: 9397757 },
  { filename: "archive-m1s.jpg", title: "ARCHIVE M1S", bytes: 8294856 },
  { filename: "synthetic-dreams.jpg", title: "Synthetic Dreams", bytes: 4961872 },
  { filename: "davy-evans.jpg", title: "@davyevans Photo by Davy Evans on May 16, 2018.", bytes: 128467 },
  { filename: "beauty-rest.jpg", title: "Beauty Rest Tendril - blackpixels", bytes: 272658 },
  { filename: "sillon11.jpg", title: "sillon11", bytes: 48277 },
  { filename: "daft-punk.jpg", title: "Daft Punk – Thomas Bangalter Playing Bass", bytes: 161478 },
];

export const referenceImages = files.map((file) => ({
  ...file,
  url: urls[`./assets/references/${file.filename}`],
}));

export const referenceImageGroups = [
  { name: 'Architecture', files: ['cut-architectures.jpg', 'dan-tobin-smith.jpg', 'plus-murs.jpg', 'ibon-aranberri.jpg', 'metaphysical-architecture.jpg', 'abre-uma-nova-aba.png', 'archive-m1s.jpg'] },
  { name: 'Product', files: ['miseico.jpg', 'mercedes-amg-gla.jpg', 'bagpal.jpg', 'arkk-pythron.jpg', 'pinterest-482.jpg', 'linus-zoll.jpg', 'synthetic-dreams.jpg'] },
  { name: 'Motion', files: ['ignant-production.jpg', 'pinterest-136.jpg', 'sergey-shurupov.jpg', 'espn-tendril.png', 'microsoft-office-ux.jpg', 'verizon-nfl.png', 'ms-illustrations.jpg', 'purity.png', 'beauty-rest.jpg', 'sillon11.jpg'] },
  { name: 'Photography', files: ['foreman-1.jpg', 'wuthipol-ujathammarat.jpg', 'square.jpg', 'de-sarthe-gallery.jpg', 'heidi-westum-07.jpg', 'davy-evans.jpg', 'daft-punk.jpg'] },
];
