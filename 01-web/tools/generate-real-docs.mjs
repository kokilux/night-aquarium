import fs from 'node:fs';
import {CATALOG,DEX_CATALOG,EVOLUTIONS,ROOMS,DESTINATIONS,BY_ID} from '../catalog.js';
import * as E from '../engine.js';
import {MAX_IMPORT_BYTES,MAX_SAVED_INSTANCES} from '../save-transfer.js';
import {careProfile,FOOD_BY_ID} from '../care-profiles.js';
import {sizeClassLabel,DISPLAY_ANCHORS,formatReference} from '../size-classes.js';
const {version}=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const animals=DEX_CATALOG.filter(s=>s.kind!=='environment'),environmentCount=CATALOG.length-animals.length;
const count=k=>animals.filter(s=>s.sizeClass===k).length;
const rows=DEX_CATALOG.map(s=>`| ${String(s.number).padStart(3,'0')} | ${s.name}<br><i>${s.scientific}</i> | ${s.natural} | ${s.feature} | ${s.motionLabel} | ${sizeClassLabel(s)}${s.referenceCm?`・${s.referenceUnit}約${s.referenceCm}cm`:''} | [生態・形](${s.referenceUrl}) / [学名](${s.taxonomyUrl}) |`).join('\n');
const review=`# ${CATALOG.length}種の実在生物：調査とゲーム表現\n\n現行一覧：Web ${version}。動物${animals.length}種・環境${environmentCount}種、${ROOMS.length}展示室のカタログから生成します。300種への拡張は未完です。資料そのものの確認日は元の記録（主に2026年11月3日）および各追加版のレビューを参照してください。生成時に外部資料を再照合したものではありません。旧版の記録は別に保管し、新展示に創作進化・架空種はありません。\n\n## 使い方と限界\n\n- **図鑑番号**：「生きものの仲間順」の通し番号です。同じ仲間ではコモン→レア→エピック→レジェンダリー→ミシック、同じレア度では分類順に並べます。検索・詳細・デザイン図鑑でも同じ番号を使い、絞り込みでは変えません。保存用の種IDは変更せず、元資料の番号は \`sourceNumber\` と各JSONに保持します。\n- **学名**：旧200種と初期増補のGBIF照合記録は \`data/\`、それ以降は各 \`EXPANSION_*_REVIEW.md\` / \`REDESIGN_*_REVIEW.md\` を参照してください。表の生成は新しい照合や全項目の正確性の保証ではありません。\n- **生息・特徴**：下表の種別資料（主に FishBase / SeaLifeBase、例外は専門機関）を登録し、生息域・体型・模様と給餌候補の作成に利用。表示文の地域は広い要約です。英文の機械抽出を含み、一部種の和名には流通名を使用。分類は資料・年代により変わります。追加種を含む全種を外部専門家が監修したものではありません。\n- **水槽での動き**：実際の暮らしや体の形を参考に、種類ごとに高速回遊・底生・静止・上下移動などを設定したゲーム内演出です。実測速度・正確な行動頻度・群れの生態を再現したものではありません。\n- **サイズ**：参考寸法は代表的な値の目安で、最大・標準・体長・甲長・体盤幅などが混在します。ゲーム上のサイズ分類や見た目は実寸比・学術分類ではありません。下表の参照リンクや種ごとの資料とあわせてご覧ください。\n- **造形**：各種にそれぞれ色・模様・輪郭を設定した低解像度の3D表現で、近縁種は共通の部品を使っています。性差・成長・地域差などは一部しか表現しません。餌、性別、繁殖や混泳は飼育方法ではありません。\n\n## 寸法と区分の再検討\n\n- 各動物の既存の参考寸法を、30cm・1m・3m・8mの境界で機械的に5区分。境界付近で表示が急に跳ねない連続曲線を使います。最大・代表寸法や測定部位が混在するため、厳密な成体サイズランキングではありません。\n- [FishBase：クマノミ](https://fishbase.se/summary/Amphiprion-clarkii)は最大15cm SL、ゲームの参考値は約14cm。[新江ノ島水族館：ネコザメ](https://www.enosui.com/diaryentry.php?eid=03946)は約1m。[NOAA：クロマグロ](https://www.fisheries.noaa.gov/feature-story/overfished-sustainable-harvests-pacific-bluefin-tuna-rebound-new-highs)は成魚が約10フィートに達し得ると記載し、ゲームでは目安2.5mを使用。クロマグロもネコザメも大型ですが、水槽では参考値の違いを連続的に反映します。\n- [NOAA：シャチ](https://www.fisheries.noaa.gov/species/killer-whale)は最大32フィート、ゲームの目安は6m。[NOAA：ジンベエザメ](https://www.fisheries.noaa.gov/new-england-mid-atlantic/atlantic-highly-migratory-species/shark-identification-cooperative-shark-0)は約12.2m。[NOAA：シロナガスクジラ](https://www.fisheries.noaa.gov/national/outreach-and-education/fun-facts-about-wonderful-whales)は最大約31m、ゲームの目安は25mです。最大・代表値は同一ではありません。\n- タカアシガニの300cmは脚を広げた幅、ガザミの20cmは甲幅、タコクラゲの20cmは傘径、ワモンダコの60cmは腕を含む全長として扱います。形や測る部位の違いがあるので、別種間の比較は大まかな目安です。追加確認の根拠と注記は \`data/size-reference-review-2026-11-03.json\`。\n\n## 補足して個別確認した例\n\n- [豪州博物館：ペリカンアンコウ](https://australian.museum/learn/animals/fishes/humpback-blackdevil-melanocetus-johnsonii-gunther-1864/)はメス約18cm・オス約2.9cm。3Dはメス型を簡略化し、表示長もメスの参考値です。\n- [下関市立しものせき水族館：ミナミハコフグ](https://www.kaikyokan.com/cms/cp_sealife/%E3%83%9F%E3%83%8A%E3%83%9F%E3%83%8F%E3%82%B3%E3%83%95%E3%82%B0/)は黄色い水玉が幼魚型。ゲームではその形を展示します。\n- [Animal Diversity Web：ヨーロッパコウイカ](https://animaldiversity.org/accounts/Sepia_officinalis/)は海底で過ごす時間が長いと記載。ゲームでは水底付近をゆっくり滑ります。\n- [分類研究：アカマンボウ属](https://www.researchgate.net/publication/324727077_A_taxonomic_review_of_Lampris_guttatus_Brunnich_1788_Lampridiformes_Lampridae_with_descriptions_of_three_new_species)では旧来の広域種を分割。展示の *Lampris guttatus* は北大西洋の種として表示し、日本近海の *L. megalopsis* と混同しません。\n- オオカナダモはGBIF採用名 *Elodea densa*、資料で *Egeria densa* とされる場合があります。ムラサキウニもGBIFの *Heliocidaris crassispina* と、資料での *Anthocidaris crassispina* が併用されます。\n- [琵琶湖博物館：ニホンイシガメ](https://www.lberi.jp/iframe_dir/data/mauremys-japonica/index.html)は水辺と陸上で活動します。ゲームの水槽は水中部分のみを描画します。\n- チョウチョウウオ類などで学名と和名がずれていた候補をGBIFの日本語名と[JAMSTECのミゾレチョウチョウウオ](https://www.godac.jamstec.go.jp/bismal/j/view/9012658)等で確認し修正。既存の保存IDを別種に転用していません。\n- [Aquarium of the Pacific：リーフィーシードラゴン](https://www.aquariumofpacific.org/onlinelearningcenter/species/leafy_seadragon)は豪州南部の温帯の海草・岩礁に生息し、ゆっくり泳いで揺れます。水槽ではゆっくり漂う形に設定。\n- [Monterey Bay Aquarium：ラッコ](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/sea-otter)、[NOAA SIMoN：ゼニガタアザラシ](https://sanctuarysimon.org/dbtools/species-database/species-info-ajax.php?sID=216)は沿岸や浅海に生息。種別資料の抽出を再確認し、深海という誤表記を修正しました。\n- [NOAA：シロナガスクジラ](https://www.fisheries.noaa.gov/species/blue-whale)の分布は北極海を除く各大洋。[NOAA：オニイトマキエイ](https://www.fisheries.noaa.gov/new-england-mid-atlantic/consultations/section-7-species-presence-information-giant-manta-rays)は外洋や生産性の高い沿岸にも現れます。\n- [広島大学：ミシシッピアカミミガメ](https://www.digital-museum.hiroshima-u.ac.jp/~main/index.php/%E3%83%9F%E3%82%B7%E3%82%B7%E3%83%83%E3%83%94%E3%82%A2%E3%82%AB%E3%83%9F%E3%83%9F%E3%82%AC%E3%83%A1)は種 *Trachemys scripta* 内の赤い耳斑を持つ亜種型。淡水・水辺に暮らし、野外への放出は禁じられています。ゲームは水中だけを表現します。\n- クロカジキは分類に差があり、GBIFは *Makaira nigricans* にまとめ、[水産庁の名称表](https://www.jfa.maff.go.jp/j/kakou/eu/attach/pdf/index-10.pdf)などではインド太平洋型を *M. mazara* と分けます。展示はGBIF採用名、分布表示は参照先FishBaseでの大西洋側です。\n\n## 種別の設定と資料\n\n| No. | 表示名・学名 | 生息地の要約 | デザイン上の特徴 | 水槽での動き | サイズの目安 | 種別資料 |\n|---:|---|---|---|---|---|---|\n${rows}\n\n## 行動表現の参考\n\n- [Journal of Fluid Mechanics：Undulatory and oscillatory swimming](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/undulatory-and-oscillatory-swimming/74B7173131202AE623DFD70215487D30)：マグロ・ウナギ・エイなどの異なる動き。\n- [新江ノ島水族館：ネコザメ](https://www.enosui.com/diaryentry.php?eid=03946)：海底性のサメと寸法の参考。\n- [NOAA：シャチ](https://www.noaa.gov/sites/default/files/legacy/document/2020/Oct/07354626580.pdf)：潜水・休息・社会行動には幅があることの参考。\n- [京都大学白浜水族館：マダコ](https://www.ecochil.net/article/8833/)：腕と吸盤の形態。\n\n記録の元データ：\`data/real-species-curation.tsv\`、\`data/gbif-taxonomy-2026-11-03.json\`、\`data/gbif-vernacular-2026-11-03.json\`、\`data/species-reference-extracts-2026-11-03.json\`。旧版の資料は \`docs/archive/SPECIES_REVIEW_2_6.md\`、旧ID判断は \`data/old-id-audit.json\`。\n`;
fs.writeFileSync('SPECIES_REVIEW.md',review);
const foodRows=animals.map(s=>{const p=careProfile(s);return `| ${s.number} | ${s.name} | ${sizeClassLabel(s)} | ${p.foods.map(f=>FOOD_BY_ID[f]?.short||f).join('、')} | ${s.referenceUnit}約${s.referenceCm}cm |`;}).join('\n');
const destinationRows=DESTINATIONS.map(d=>`| ${d.name} | ${d.time/E.HOUR}時間 | ${d.demo/1000}秒 | Lv.${E.explorationUnlockLevel(d.id)}（発見${d.unlock}種） |`).join('\n');
const care=`# お世話・大きさ・繁殖：Web ${version}

> 現行カタログと \`engine.js\`・\`care-profiles.js\`・\`size-classes.js\` から生成したゲーム仕様です。実際の飼育方法ではありません。以前の仕様は \`docs/archive/\`、現在の保存互換性は [セーブ互換性](https://github.com/kokilux/night-aquarium/blob/main/01-web/docs/SAVE_COMPATIBILITY.md) を参照してください。

## 展示とお世話

- ${CATALOG.length}種（動物${animals.length}・環境${environmentCount}）を${ROOMS.length}展示室で表現します。300種は未達です。
- 1ページに最大${E.MAX_DISPLAY_PER_PAGE}体を表示します。室全体を20体に制限する機能ではありません。同じ展示室に複数の表示ページを作れます。繁殖用水槽は全体で最大${E.MAX_BREEDING_TANKS}つです。
- 図鑑番号は仲間順・仲間の中ではレア度の低い順の連番です。「出会った順」は保存済みの発見記録の順序、未発見はその後の番号順です。絞り込み・別の並び替えでも番号は変わらず、セーブ用の種IDや獲得個体は変更しません。
- 対応する生きものを実際に1種以上発見すると、その生きものが入れる水槽を表示します。館内・切替・図鑑の水槽絞り込み・移動先・繁殖用水槽の作成候補で同じ条件です。既に個体がいる水槽は引き続き利用でき、未解放の既存の空き繁殖槽は削除せず保管します。対応する生息環境の解放済み水槽に移せます。個体には任意の名前をつけられます。旧配置の正規化・保管の範囲は保存互換性の説明を参照してください。
- おかえり記録・探索／誕生のお知らせ・個体追尾は、その個体を割り当てた表示ページへ案内します。お世話のおすすめも空腹の個体がいるページと展示水槽の水質を使い、魚の獲得順からページを推測しません。
- **画面からの給餌対象は現在の表示ページの獲得動物**です。ページを変えても同じ槽／水質の給餌回数は共有します。環境${environmentCount}種・デモ見本・保管個体は餌や繁殖の対象ではありません。
- プランクトン、小さな虫、小魚・貝・甲殻類、水草・海藻、専用食の5グループ。手動で好物を選ぶと育成度+12、その他の対応餌と「おまかせ」は+8、共生による追加があります。対象がいない場合は回数を消費しません。
- 給餌は基本1日2回、ボーナス込み最大5回。おなかは最大100、適合餌で+35、1時間につき${E.SATIETY_DECAY_PER_HOUR}減少します。20未満では放置成長と繁殖を休みますが、病気・死亡の罰はありません。
- 餌の落下、口元で縮む餌と泡、個体の性格・動きはゲーム演出です。OSの「動きを減らす」では一部の演出を省きます。実際の捕食や生態を厳密に再現しません。
- 飾りの個数は共通の所持数を使い、配置は生息展示／水質ごとです。繁殖用水槽の飾り位置は対応する生息展示と共通です。

## 栄養キューブ

- 探索の15%や、同種${E.MAX_PER_SPECIES}体の上限を超えた動物・獲得済みの環境種・飾りから得るゲーム内アイテムです。育成度+10、2回目以降のお相手、飾りの解放に各1個を使います。最初のお相手は全体で1回無料です。実際の餌ではありません。
- 保管個体・環境種も含む保存上限${MAX_SAVED_INSTANCES.toLocaleString('en-US')}体に達した場合、探索・今日の魚は新しい個体の代わりにキューブ1個となり、未獲得種を発見済みにはしません。お相手の交換・デモ見本のお迎えは消費なしで断り、繁殖はお休みします。既存個体の削除や別種への変換はしません。

## 繁殖

- 同種のゲーム属性♂♀を**同じ繁殖用水槽**へ入れ、育成度A（40）以上、判定時のおなか20以上、親子・兄弟姉妹でないことが条件です。通常の展示室では繁殖しません。
- 同種は全水槽合計最大${E.MAX_PER_SPECIES}体。表示ページの上限は繁殖条件ではありません。判定は1回${E.BREED_CHANCE*100}%、通常${E.BREED_NORMAL_INTERVAL/E.HOUR}時間／デモ${E.BREED_DEMO_INTERVAL/1000}秒、留守中は最大7回分です。
- 始まったタイマーの時刻・間隔をデモ設定の切替だけでは書き換えません。ただし移動、ペアの変更や不成立で判定対象は変わります。旧保管種のタイマーを現行種の繁殖として実行しません。
- 性転換・雌雄同体・幼生・実際の混泳適性などは再現していません。研究・飼育には使わないでください。

## 探索：通常版とデモ

- 新しい通常セーブの初回だけ30秒で${BY_ID[E.FIRST_EXPLORATION_SPECIES].name}に出会い、発見で開く冷たい海の水槽へ案内します。2回目以降は下表の通常時間です。既存の初回探索やタイマーを短縮しません。
- 今日の魚は、実際に開いている水槽に対応する生きものから抽選します。初回受取条件を満たした保管種のみの旧セーブでは沿岸の${BY_ID[E.FIRST_EXPLORATION_SPECIES].name}を迎え直せます。獲得結果が確定してから受取済みにし、抽選失敗で権利を消費しません。
- 通常の探索券は${E.stockInterval({settings:{demo:false}})/E.HOUR}時間／枚、デモは${E.DEMO_STOCK_INTERVAL/1000}秒／枚、最大3枚です。

- 館長Lvは現行図鑑の異なる発見${E.DIRECTOR_LEVEL_SIZE}種ごとに1上昇（0種はLv.1）。新たな経験値フィールドは作りません。旧保管種・重複・デモ見本は数えません。探索先は下表の順で解放し、進行中の探索は新しい条件にかかわらず完了できます。

| 行き先 | 通常時間 | デモ時間 | 解放条件 |
| --- | --- | --- | --- |
${destinationRows}

- デモの全公開は全${CATALOG.length}種の見本と展示・探索先を開きます。見本を見るだけでは獲得・発見に数えず、明示的にお迎えしたときだけ個体になります。通常版にはこの操作はありません。
- 通常版はデモの保存を参照・自動変換しません。短縮タイマー・デモ履歴を含むJSONの取り込みも拒否します。
- 手動JSONの検証上限は${MAX_IMPORT_BYTES/(1024*1024)}MB・個体${MAX_SAVED_INSTANCES.toLocaleString('en-US')}体です。室の表示上限とは異なり、ブラウザ容量が先に尽きる場合もあります。保存前後のJSONを保管してください。

## 大きさの見せ方

- ${animals.length}動物の参考寸法を小型（30cm未満）${count('small')}・中型（30cm〜1m未満）${count('medium')}・大型（1〜3m未満）${count('large')}・超大型（3〜8m未満）${count('giant')}・超巨大（8m以上）${count('colossal')}に分類。環境${environmentCount}種は対象外です。
- 参考寸法に応じて基準長が連続的に変わります。巨大な差を同じ水槽で見せるため実寸比を圧縮し、境界で急変しない対数補間を使います。参考値は最大・代表寸法や測定部位が混在し、学術的なサイズ順位や個体の実測ではありません。
- 基準長は${DISPLAY_ANCHORS.map(([cm,length])=>`${formatReference(cm)}→${length.toFixed(2)}`).join('、')}のゲーム単位。保存された個体差を変えず、表示変動は±5%、子の成長倍率は95〜100%。密度・姿勢・向きでも見え方が変わります。
- 「この水槽の大きさを比べる」は同ページ内の個体差を含む参考寸法と、その比例バーを表示します。cm・mとも小数点以下最大2桁へ丸め、保存された個体サイズや並び順の計算値は変えません。

## ${animals.length}種のゲーム内設定

| No. | 種類 | ゲームサイズ | 食べられる餌 | 参考寸法 |
|---:|---|---|---|---|
${foodRows}

種別資料と科学的な限界は \`SPECIES_REVIEW.md\`、過去のゲーム仕様は \`docs/archive/CARE_AND_BREEDING_2_6.md\` を参照してください。
`;
fs.writeFileSync('CARE_AND_BREEDING.md',care);
console.log(`Built species research and care notes for ${CATALOG.length} species; ${EVOLUTIONS.length} fictional evolutions`);
