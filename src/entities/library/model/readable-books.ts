/** Файл книги на диске. Скан – страницами, электронная книга – обычным текстом. */
export type BookFormat = "pdf" | "djvu" | "epub" | "fb2";

export type ReadableBook = {
  id: string;
  title: string;
  author: string;
  format: BookFormat;

};

export const formatLabel: Record<BookFormat, string> = {
  pdf: "PDF",
  djvu: "DJVU",
  epub: "EPUB",
  fb2: "FB2",
};
