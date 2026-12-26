import type { Entry } from "@karaoke/shared";

const videos: [videoId: string, title: string][] = [
  ["BSooJV4rkfE", "Ngỡ, tone nữ"],
  ["W8GnkMoWFlY", "Dancing Queen, ABBA"],
  ["jijWjlS_Iu0", "Sailor Song, cố ý chọn video chặn nhúng"],
  ["_HYPNUIGdgw", "Căn Nhà Dĩ Vãng"],
  ["uFBm0TTHQJ4", "Khó, Khắc Việt"],
  ["eR4b3jfcuu8", "Flowers, Miley Cyrus"],
  ["0Vnznsk8A1M", "Uống Cạn Ký Ức"],
  ["SiOgEqDvS04", "Schlager Medley, Marc Pircher"],
  ["oGadzVXdMp0", "Liên khúc Bolero Trữ Tình"],
  ["Yss4HSDLDdA", "Love Song, Adele"],
  ["-TngV5QmRSA", "Bài Ca Tình Yêu"],
  ["dO38S0ss12E", "Hooked On A Feeling, Blue Swede"],
  ["jXBvZgvP_qs", "Ngẫu Hứng Bolero"],
  ["lMgo0Rzhcnw", "Ruby, Kenny Rogers"],
  ["HdEU5USds3Y", "30 Minuten Schlager Nonstop"],
  ["eUrWzHr-ILA", "New York, New York, Liza Minnelli"],
];

export const songs: Entry[] = videos.map(([videoId, title], index) => ({
  id: String(index + 1),
  videoId,
  title,
  singer: `Khách ${(index % 3) + 1}`,
}));
