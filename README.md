# Duvar

Telefon, tablet ve bilgisayar için duvar kâğıdı sitesi. Aradığın kelimeyi (Türkçe yazsan da) 80'den fazla duvar kâğıdı sitesinde birden arar, ekranının oranındaki resimleri gösterir, tam ekranına göre kırpıp indirir.

## Nasıl çalışıyor

- `index.html`, `stil.css` ve `*.js`: sayfanın kendisi. Derleme yok; dosyalar olduğu gibi yayımlanır.
- `siteler.json`: sitelerin adı, adresi ve sayfalarının nasıl okunacağı. `motor.js` bu kurallarla resimleri bulur.
- `tara.mjs`: her gece (`.github/workflows/liste.yml`) sitelerin yeni resimlerini konu konu listeler. Yalnızca adres ve ad kaydeder, resim kopyalamaz. `robots.txt` kurallarına uyar, her siteye saniyede en çok bir istek gönderir.
- `veri/`: ilk liste. Güncel olanı `veri` dalında durur, sayfa hangisi yeniyse onu okur.
- `konular.json`: taranan konular (İngilizcesi, Türkçesi). Sırası önemli: yeni konu yalnızca **sona** eklenir.
- `sozluk.json`: Türkçe aramaların İngilizcesi. Sözlükte olmayan kelime MyMemory'ye sorulur.

Kapakları küçültmek ve resmi ekrana göre kırpmak için ücretsiz [wsrv.nl](https://wsrv.nl) kullanılır. Favoriler ve ayarlar yalnızca kullanılan tarayıcıda saklanır.

## Bilgisayarda denemek

```sh
python3 -m http.server 8000        # sonra http://localhost:8000
node tara.mjs --dakika 5           # listeyi yenilemek için (Node 20+ ve curl gerekir)
```

## Haklar

Resimler kendi sitelerinden gelir, hakları sahiplerinindir; her resmin sayfası “Sitede aç” ile açılır. Yazı tipi Outfit (SIL Open Font License, `dosya/Outfit-OFL.txt`), simgeler Google Material Icons (Apache 2.0).
