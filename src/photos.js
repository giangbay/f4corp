// Ảnh minh hoạ từ Unsplash (giấy phép Unsplash: dùng miễn phí, ghi nguồn tác giả).
// Khi có ảnh thật của quán, chỉ cần thay `key` hoặc đổi sang `src` trong /uploads.

export const PHOTOS = {
  sunlitWindow: {
    key: "photo-1792325416561-76b46e59783c",
    alt: "Bàn gỗ tròn và ghế mây bên ô cửa kính ngập nắng",
    author: "Mustafa Sheikhmouss",
    username: "xalo_mustafa",
  },
  latteArt: {
    key: "photo-1541167760496-1628856ab772",
    alt: "Barista đang rót sữa tạo hình latte art",
    author: "Fahmi Fakhrudin",
    username: "fahmipaping",
  },
  cupOnWood: {
    key: "photo-1593443320739-77f74939d0da",
    alt: "Tách sứ trắng và đĩa lót đặt trên bàn gỗ",
    author: "tabitha turner",
    username: "tabithaturnervisuals",
  },
  woodenRoom: {
    key: "photo-1544031064-9de80864ade5",
    alt: "Không gian quán với bàn ghế gỗ và tường trắng",
    author: "Janosch Lino",
    username: "janoschlino",
  },
  outdoorSeat: {
    key: "photo-1778233156690-502b488e2fc6",
    alt: "Bàn đá nhỏ và ghế ngồi ngoài hiên quán trong ngày nắng",
    author: "Roman",
    username: "rm_reins",
  },
  phin: {
    key: "photo-1789993603890-da860709dc9d",
    alt: "Phin cà phê đang nhỏ giọt vào ly thuỷ tinh",
    author: "Minh Đức",
    username: "meanduck",
  },
  bookAndCoffee: {
    key: "photo-1641516700730-99a54e7091a0",
    alt: "Một cuốn sách mở và tách cà phê trên bàn",
    author: "Sixteen Miles Out",
    username: "sixteenmilesout",
  },
  friendsTalking: {
    key: "photo-1777464320955-1f884994b3ea",
    alt: "Hai người bạn trò chuyện bên bàn cà phê",
    author: "Haberdoedas",
    username: "haberdoedas",
  },
  latteCups: {
    key: "photo-1775203291807-c086b69cba1a",
    alt: "Nhiều ly cà phê sữa với hình latte art sẵn sàng phục vụ",
    author: "Ines Iachelini",
    username: "nekoburro",
  },
  eveningLights: {
    key: "photo-1764964048064-a48368fe7c3e",
    alt: "Quán cà phê buổi tối dưới những bóng đèn vàng ấm",
    author: "Tim Raderschad",
    username: "cstrnt_",
  },
  espressoShot: {
    key: "photo-1736813132132-7cd457c12ea6",
    alt: "Máy pha đang chiết espresso vào ly thuỷ tinh",
    author: "Cemrecan Yurtman",
    username: "cmrcn_",
  },
  beans: {
    key: "photo-1447933601403-0c6688de566e",
    alt: "Hạt cà phê rang đậm màu",
    author: "Mike Kenneally",
    username: "asthetik",
  },
  espressoMachine: {
    key: "photo-1461988366670-48e401bafb0a",
    alt: "Cận cảnh máy pha espresso tại quầy bar",
    author: "Crew",
    username: "crew",
  },
  pourOver: {
    key: "photo-1587955245893-389f2215c6eb",
    alt: "Pha cà phê thủ công bằng bình Chemex và ấm cổ ngỗng",
    author: "Kevin Canlas",
    username: "kvncnls",
  },
  pouringMug: {
    key: "photo-1522012188892-24beb302783d",
    alt: "Rót cà phê đen vào cốc sứ trên bàn gỗ",
    author: "Nathan Dumlao",
    username: "nate_dumlao",
  },
  holdingMug: {
    key: "photo-1558086478-d632ccc5a833",
    alt: "Đôi tay ôm cốc cà phê ấm",
    author: "Anthony Tran",
    username: "anthonytran",
  },
  sunbeam: {
    key: "photo-1771575520070-077447ccd993",
    alt: "Vệt nắng chiếu vào không gian quán cà phê",
    author: "Adhitya Sibikumar",
    username: "adhitya_2505",
  },
  plantsInterior: {
    key: "photo-1758426637742-80bd0f983611",
    alt: "Góc quán với bàn ghế và cây xanh",
    author: "Kouji Tsuru",
    username: "pafuxu",
  },
  vase: {
    key: "photo-1777891734004-4eeb16ccb8ae",
    alt: "Lọ hoa nhỏ trên bàn gỗ",
    author: "Nicole Almendrada",
    username: "nicolealmendrada",
  },
  mugShelf: {
    key: "photo-1563696629964-8c3ce077cf3e",
    alt: "Những chiếc cốc gốm thủ công xếp trên kệ gỗ",
    author: "Eric Prouzet",
    username: "eprouzet",
  },
  patio: {
    key: "photo-1731909997813-f3061fe69686",
    alt: "Hiên quán nhỏ với bàn ghế và nhiều cây xanh",
    author: "Duong Ngan",
    username: "nganduong93",
  },
  streetFront: {
    key: "photo-1717924070810-a178d8540110",
    alt: "Khách ngồi trước một quán cà phê ven phố",
    author: "Duke Nguyen",
    username: "duke_nguyen",
  },
  hanoiStreet: {
    key: "photo-1613131145282-9476375618e1",
    alt: "Xe máy qua lại trên con phố ban ngày",
    author: "Elliot Andrews",
    username: "elliot_ra8",
  },
};

const WIDTHS = [480, 800, 1200, 1600];

export function photoSrc(photo, width = 1200) {
  return `https://images.unsplash.com/${photo.key}?auto=format&fit=crop&w=${width}&q=75`;
}

export function photoSrcSet(photo, maxWidth = 1600) {
  return WIDTHS.filter((width) => width <= maxWidth)
    .map((width) => `${photoSrc(photo, width)} ${width}w`)
    .join(", ");
}

export function photoCreditUrl(photo) {
  return `https://unsplash.com/@${photo.username}?utm_source=moc_nhien&utm_medium=referral`;
}

export const UNSPLASH_URL = "https://unsplash.com/?utm_source=moc_nhien&utm_medium=referral";
