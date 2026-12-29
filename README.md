# Duvar

Telefon, tablet ve bilgisayar için duvar kâğıdı sitesi. Aradığın kelimeyi (Türkçe yazsan da) 350'den fazla duvar kâğıdı sitesinde ve koleksiyonunda birden arar, ekranının oranındaki resimleri gösterir, tam ekranına göre kırpıp indirir.

“Kendi resmin” ile telefondaki ya da bilgisayardaki bir resim de (örneğin Pinterest'ten kaydedilen) aynı şekilde kırpılır; resim tarayıcıdan çıkmaz.

## Nasıl çalışıyor

- `index.html`, `stil.css` ve `*.js`: sayfanın kendisi. Derleme yok; dosyalar olduğu gibi yayımlanır.
- `siteler.json`: sitelerin adı, adresi ve sayfalarının nasıl okunacağı. `motor.js` bu kurallarla resimleri bulur.
- `tara.mjs`: her gece (`.github/workflows/liste.yml`) sitelerin yeni resimlerini konu konu listeler. Yalnızca adres ve ad kaydeder, resim kopyalamaz. `robots.txt` kurallarına uyar, her sitenin sayfasına saniyede en çok bir istek gönderir.
- `depo.mjs`: WordPress, Blogger ve site haritası olan duvar kâğıdı sitelerini, bir de GitHub'daki açık duvar kâğıdı koleksiyonlarını aynı kurallarla gezer; her sitenin listesi kendi dosyasında durur (`depo/`), `--dagit` bunları konulara dağıtır.
- `dizin.mjs`: hangi kelimenin hangi konularda geçtiğini yazar (arama bunu kullanır).
- `discord.js`: Discord bölümü. Profil ve sunucu banner'ı, avatar, davet arka planı; resim tarayıcıda kesilir, hiçbir yere yüklenmez.
- `arsiv.mjs`: Türk sitelerinin (Duvarkağıtları.com ve Türkçe duvar kâğıdı blogları) bütün resimlerini Türkçe adları ve kendi konularıyla ayrı bir arşive yazar (`veri/{y,d}/tr-*.json`, `veri/turk.json`). Her gece kaldığı yerden sürer; aramalarda bu sitelere ağırlık verilir.
- `gif.mjs`: Discord bölümündeki hareketli banner ve avatarları listeler (`veri/gif.json`): pfps.gg, Tenor, GIPHY, GIFDB, GIFimage. Yalnızca adres, boyut ve ad yazar; dosyalar kendi sitelerinden açılır, seçilen parçayı wsrv.nl keser.
- `renk.mjs`: listedeki resimlerin küçük kapaklarına bir kez bakıp öne çıkan renklerini yazar (`renk.js`), kapağı saklamaz. Kapağı olmayanları, renge göre ararken tarayıcı ölçer.
- `ag.mjs`: iki taramanın ortak ağ kuralları.
- `veri/`: ilk liste. Güncel olanı `veri` dalında durur, sayfa hangisi yeniyse onu okur.
- Dik ekranda az sonuç çıkan aramaların sonuna, net yatay resimlerin ortasından kesilenler eklenir.
- `konular.json`: taranan konular (İngilizcesi, Türkçesi, az resim çıkanlarda ek arama kelimeleri). Sırası önemli: yeni konu yalnızca **sona** eklenir.
- `sozluk.json`: Türkçe aramaların İngilizcesi. Sözlükte olmayan kelime MyMemory'ye sorulur.

Kapakları küçültmek ve resmi ekrana göre kırpmak için ücretsiz [wsrv.nl](https://wsrv.nl) kullanılır. Favoriler ve ayarlar yalnızca kullanılan tarayıcıda saklanır.

## Bilgisayarda denemek

```sh
python3 -m http.server 8000        # sonra http://localhost:8000
node tara.mjs --dakika 5           # listeyi yenilemek için (Node 20+ ve curl gerekir)
npm i --no-save sharp && node renk.mjs --dakika 5   # renkler için
```

## Haklar

Resimler kendi sitelerinden gelir, hakları sahiplerinindir; her resmin sayfası “Sitede aç” ile açılır. Yazı tipi Outfit (SIL Open Font License, `dosya/Outfit-OFL.txt`), simgeler Google Material Icons (Apache 2.0).
