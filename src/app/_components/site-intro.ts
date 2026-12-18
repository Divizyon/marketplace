// Açılış animasyonu sahnesi (DESIGN.md · Açılış animasyonu). Açılış demosundan iki varyantın
// birebir aktarımı: "Fikir 1 · beyaz" (site koyu temada açılınca) ve "2c · yay" (açık temada açılınca).
// Demodaki gibi her karede sahne sıfırlanır ve t anına göre yeniden kurulur; zamanlama ve geometri aynıdır.

// Logo, Divizyon-disi.png'den vektörleştirildi (harf başına: out = harf konturu, org = turuncu bölge)
const LET: { ch: string; box: number[]; deep: number[]; out: string[]; org: string[] }[] = [
  {
    ch: "D",
    box: [100, 132, 266, 312],
    deep: [228.8181818181818, 217.63636363636363],
    out: [
      "M117.0 132.0 L113.0 132.7 L110.0 133.7 L108.0 134.7 L106.0 136.2 L104.0 138.2 L102.0 141.0 L100.6 144.0 L99.5 149.0 L99.5 295.0 L99.7 297.0 L100.9 301.0 L101.8 303.0 L103.8 306.0 L106.0 308.1 L109.0 310.0 L112.0 311.3 L117.0 312.3 L177.0 312.3 L189.0 311.3 L192.0 310.7 L195.0 310.4 L201.0 309.2 L208.0 307.4 L214.0 305.4 L221.0 302.4 L227.0 299.3 L232.3 296.0 L241.0 289.2 L245.2 285.0 L250.1 279.0 L255.3 271.0 L258.3 265.0 L261.2 258.0 L263.3 251.0 L265.3 242.0 L266.3 234.0 L266.7 226.0 L266.5 213.0 L265.3 202.0 L263.2 192.0 L261.4 186.0 L258.0 178.0 L255.5 173.0 L252.4 168.0 L246.2 160.0 L241.0 154.8 L232.0 147.7 L231.0 147.3 L227.0 144.7 L219.0 140.7 L214.0 138.7 L204.0 135.7 L193.0 133.5 L187.0 132.7 L179.0 132.3 L178.0 132.0 L118.0 132.0Z",
      "M140.0 164.5 L139.3 165.0 L139.3 279.0 L140.0 279.5 L173.0 279.5 L177.0 279.3 L184.0 278.3 L192.0 276.2 L199.0 273.4 L203.0 271.3 L206.0 269.3 L210.0 265.8 L212.8 263.0 L215.3 260.0 L218.3 255.0 L220.2 251.0 L221.4 248.0 L223.3 241.0 L224.3 235.0 L224.7 229.0 L225.0 228.0 L225.0 216.0 L224.3 209.0 L223.3 203.0 L221.4 196.0 L220.2 193.0 L218.3 189.0 L215.3 184.0 L212.8 181.0 L208.8 177.0 L206.0 174.7 L203.0 172.7 L197.0 169.7 L188.0 166.7 L183.0 165.7 L174.0 164.7 L141.0 164.5Z",
    ],
    org: [],
  },
  {
    ch: "ı",
    box: [292, 185, 335, 374],
    deep: [313.0576923076923, 261.61538461538464],
    out: [
      "M309.0 185.0 L306.0 185.6 L303.0 186.7 L300.0 188.8 L297.9 191.0 L296.6 193.0 L294.9 197.0 L293.7 204.0 L293.7 295.0 L294.6 301.0 L295.6 304.0 L297.9 308.0 L300.0 310.2 L303.0 312.2 L306.0 313.3 L312.0 314.3 L315.0 314.3 L317.0 314.0 L320.0 313.4 L323.0 312.3 L326.4 310.0 L328.4 308.0 L330.4 305.0 L331.3 303.0 L332.3 299.0 L332.7 293.0 L332.5 202.0 L332.3 200.0 L331.2 196.0 L330.3 194.0 L328.3 191.0 L326.0 188.6 L323.0 186.7 L320.0 185.5 L316.0 184.7 L310.0 184.7Z",
      "M310.0 335.0 L305.0 335.8 L300.0 337.7 L297.0 339.8 L295.0 342.0 L293.6 344.0 L292.6 346.0 L291.6 349.0 L291.1 355.0 L291.6 360.0 L293.0 364.0 L294.9 367.0 L297.0 369.2 L300.0 371.2 L302.0 372.2 L306.0 373.3 L311.0 374.0 L316.0 374.0 L317.0 373.7 L321.0 373.3 L324.0 372.4 L328.0 370.4 L331.6 367.0 L332.4 366.0 L334.4 362.0 L335.3 357.0 L335.3 352.0 L334.3 347.0 L333.4 345.0 L331.5 342.0 L328.0 338.6 L324.0 336.5 L321.0 335.6 L317.0 335.0 L311.0 335.0Z",
    ],
    org: [
      "M310.0 335.0 L305.0 335.8 L300.0 337.7 L297.0 339.8 L295.0 342.0 L293.6 344.0 L292.6 346.0 L291.6 349.0 L291.1 355.0 L291.6 360.0 L293.0 364.0 L294.9 367.0 L297.0 369.2 L300.0 371.2 L302.0 372.2 L306.0 373.3 L311.0 374.0 L316.0 374.0 L317.0 373.7 L321.0 373.3 L324.0 372.4 L328.0 370.4 L331.6 367.0 L332.4 366.0 L334.4 362.0 L335.3 357.0 L335.3 352.0 L334.3 347.0 L333.4 345.0 L331.5 342.0 L328.0 338.6 L324.0 336.5 L321.0 335.6 L317.0 335.0 L311.0 335.0Z",
    ],
  },
  {
    ch: "v",
    box: [353, 185, 479, 314],
    deep: [414.3333333333333, 288.6666666666667],
    out: [
      "M366.0 185.0 L363.0 185.7 L360.0 187.0 L357.0 189.3 L354.7 192.0 L353.7 194.0 L352.7 198.0 L352.7 203.0 L353.6 207.0 L364.7 233.0 L366.2 236.0 L368.6 242.0 L390.4 292.0 L392.8 298.0 L395.6 303.0 L398.6 307.0 L401.0 309.4 L405.0 312.0 L408.0 313.3 L413.0 314.3 L419.0 314.3 L424.0 313.2 L428.0 311.4 L432.0 308.4 L434.2 306.0 L436.3 303.0 L439.2 297.0 L466.6 234.0 L478.1 208.0 L479.3 204.0 L479.5 202.0 L479.5 198.0 L479.2 196.0 L478.3 193.0 L476.5 190.0 L474.0 187.5 L471.0 185.7 L466.0 184.5 L461.0 184.5 L459.0 184.7 L455.0 185.8 L453.0 186.7 L451.2 188.0 L449.0 190.2 L447.0 193.0 L444.8 197.0 L418.8 261.0 L418.2 263.0 L417.0 265.5 L415.6 263.0 L412.2 254.0 L390.8 201.0 L389.4 197.0 L386.3 191.0 L383.0 187.6 L379.0 185.6 L375.0 184.7 L367.0 184.8Z",
    ],
    org: [
      "M458.0 185.0 L455.0 185.8 L453.0 186.7 L451.2 188.0 L448.0 191.5 L445.8 195.0 L441.8 204.0 L437.2 216.0 L434.6 222.0 L417.4 265.0 L417.0 265.5 L415.6 263.0 L399.4 222.0 L398.0 219.7 L373.6 253.0 L373.8 254.0 L379.2 266.0 L381.6 272.0 L390.4 292.0 L392.8 298.0 L395.6 303.0 L396.0 303.6 L397.0 304.1 L453.8 263.0 L455.4 260.0 L476.7 211.0 L477.3 210.0 L479.3 204.0 L479.5 202.0 L479.4 197.0 L478.3 193.0 L476.5 190.0 L474.0 187.5 L471.0 185.7 L468.0 184.8 L466.0 184.5 L459.0 184.7Z",
    ],
  },
  {
    ch: "i",
    box: [496, 125, 540, 314],
    deep: [518, 237.39423076923077],
    out: [
      "M516.0 125.0 L511.0 125.6 L507.0 126.7 L503.0 128.9 L500.6 131.0 L499.7 132.0 L497.8 135.0 L496.7 138.0 L496.0 143.0 L496.0 146.0 L496.7 151.0 L497.5 153.0 L499.7 157.0 L502.0 159.4 L505.0 161.4 L507.0 162.4 L510.0 163.3 L514.0 164.0 L520.0 164.0 L526.0 163.3 L529.0 162.4 L533.0 160.3 L535.5 158.0 L538.3 154.0 L539.1 152.0 L540.3 146.0 L540.3 143.0 L539.5 138.0 L538.4 135.0 L537.3 133.0 L535.6 131.0 L533.0 128.8 L531.0 127.6 L526.0 125.8 L520.0 125.0 L517.0 125.0Z",
      "M515.0 185.0 L511.0 185.7 L509.0 186.5 L507.0 187.5 L503.8 190.0 L501.5 193.0 L500.5 195.0 L499.7 197.0 L498.8 202.0 L498.7 296.0 L499.8 302.0 L500.6 304.0 L501.6 306.0 L504.0 309.2 L508.0 312.2 L511.0 313.4 L515.0 314.3 L521.0 314.3 L526.0 313.3 L528.0 312.4 L530.0 311.3 L532.0 309.6 L533.4 308.0 L535.3 305.0 L536.4 302.0 L537.3 298.0 L537.5 203.0 L537.2 200.0 L536.2 196.0 L535.3 194.0 L533.4 191.0 L531.0 188.6 L528.0 186.7 L525.0 185.6 L520.0 184.7 L516.0 184.7Z",
    ],
    org: [
      "M516.0 125.0 L511.0 125.6 L507.0 126.7 L503.0 128.9 L500.6 131.0 L499.7 132.0 L497.8 135.0 L496.7 138.0 L496.0 143.0 L496.0 146.0 L496.7 151.0 L497.5 153.0 L499.7 157.0 L502.0 159.4 L505.0 161.4 L507.0 162.4 L510.0 163.3 L514.0 164.0 L520.0 164.0 L526.0 163.3 L529.0 162.4 L533.0 160.3 L535.5 158.0 L538.3 154.0 L539.1 152.0 L540.3 146.0 L540.3 143.0 L539.5 138.0 L538.4 135.0 L537.3 133.0 L535.6 131.0 L533.0 128.8 L531.0 127.6 L526.0 125.8 L520.0 125.0 L517.0 125.0Z",
      "M515.0 185.0 L511.0 185.7 L509.0 186.5 L505.0 188.9 L502.9 191.0 L501.0 194.0 L499.7 197.0 L498.7 203.0 L498.7 229.0 L498.9 230.0 L502.0 228.3 L511.9 221.0 L535.0 204.4 L536.8 203.0 L537.4 202.0 L536.5 197.0 L535.3 194.0 L533.4 191.0 L531.0 188.6 L528.0 186.7 L525.0 185.6 L520.0 184.7 L516.0 184.7Z",
    ],
  },
  {
    ch: "z",
    box: [562, 187, 671, 312],
    deep: [619, 243.85714285714286],
    out: [
      "M574.0 187.0 L570.0 187.7 L568.0 188.6 L565.0 190.9 L563.5 193.0 L562.6 195.0 L562.0 198.0 L561.7 202.0 L562.6 207.0 L564.8 211.0 L567.0 213.0 L569.0 214.2 L573.0 215.3 L575.0 215.5 L623.0 215.5 L623.8 216.0 L568.6 282.0 L566.5 285.0 L564.8 288.0 L563.6 291.0 L562.7 295.0 L562.7 299.0 L563.7 303.0 L564.6 305.0 L566.8 308.0 L570.0 310.4 L572.0 311.4 L576.0 312.3 L659.0 312.3 L664.0 311.1 L667.0 309.3 L669.1 307.0 L670.2 305.0 L671.1 302.0 L671.5 297.0 L671.2 294.0 L670.4 291.0 L669.4 289.0 L668.0 287.2 L666.0 285.5 L664.0 284.6 L661.0 283.7 L659.0 283.5 L608.0 283.5 L607.0 283.5 L606.5 283.0 L664.2 214.0 L666.4 210.0 L667.3 207.0 L667.6 205.0 L667.8 202.0 L667.4 198.0 L666.3 195.0 L664.2 192.0 L663.0 190.8 L660.0 188.8 L657.0 187.6 L651.0 186.7 L576.0 186.7 L575.0 186.9Z",
    ],
    org: [
      "M574.0 187.0 L570.0 187.7 L568.0 188.6 L566.0 190.0 L564.9 191.0 L563.6 193.0 L564.5 194.0 L601.0 215.4 L623.0 215.5 L623.8 216.0 L617.3 224.0 L617.3 225.0 L641.0 240.3 L642.0 240.5 L646.0 235.7 L663.4 215.0 L665.4 212.0 L666.4 210.0 L667.3 207.0 L667.6 205.0 L667.8 202.0 L667.4 198.0 L666.3 195.0 L664.2 192.0 L663.0 190.8 L660.0 188.8 L657.0 187.6 L651.0 186.7 L576.0 186.7 L575.0 186.9Z",
    ],
  },
  {
    ch: "y",
    box: [680, 185, 807, 360],
    deep: [742.3333333333334, 290],
    out: [
      "M694.0 184.9 L690.0 185.8 L688.0 186.7 L686.0 188.0 L683.8 190.0 L681.7 193.0 L680.8 195.0 L680.0 200.0 L680.6 206.0 L681.6 209.0 L685.8 219.0 L688.2 224.0 L695.8 242.0 L697.3 245.0 L723.4 305.0 L723.4 306.0 L709.6 336.0 L708.5 339.0 L707.7 343.0 L707.8 347.0 L708.8 351.0 L711.0 354.7 L713.0 356.8 L715.0 358.3 L718.0 359.5 L722.0 360.3 L727.0 360.3 L732.0 359.4 L735.0 358.2 L739.2 355.0 L741.5 352.0 L743.3 349.0 L745.2 345.0 L775.0 277.1 L795.4 231.0 L795.7 230.0 L796.3 229.0 L799.7 221.0 L801.2 218.0 L806.3 206.0 L807.3 200.0 L807.0 197.0 L806.3 194.0 L805.3 192.0 L803.2 189.0 L802.0 187.8 L798.0 185.6 L795.0 184.7 L793.0 184.5 L789.0 184.6 L787.0 184.7 L784.0 185.5 L781.0 186.6 L778.0 188.6 L775.8 191.0 L773.7 194.0 L770.8 200.0 L766.2 212.0 L765.6 213.0 L750.4 251.0 L747.8 257.0 L745.2 264.0 L744.0 265.3 L718.6 202.0 L717.3 198.0 L714.4 192.0 L713.1 190.0 L711.0 187.8 L707.0 185.6 L703.0 184.7 L701.0 184.5 L695.0 184.7Z",
    ],
    org: [
      "M694.0 184.9 L690.0 185.8 L688.0 186.7 L686.0 188.0 L683.8 190.0 L681.7 193.0 L680.8 195.0 L680.0 200.0 L680.6 206.0 L681.6 209.0 L685.8 219.0 L688.2 224.0 L689.7 228.0 L697.3 245.0 L703.7 260.0 L705.2 263.0 L714.6 285.0 L716.5 289.0 L717.0 289.4 L738.0 302.7 L740.0 304.3 L741.0 304.7 L754.0 313.3 L757.0 315.1 L758.0 315.4 L758.4 315.0 L789.0 245.3 L805.1 209.0 L805.6 207.0 L805.0 206.5 L776.0 198.6 L774.0 198.3 L773.0 197.8 L772.0 197.8 L770.8 200.0 L766.2 212.0 L765.6 213.0 L750.4 251.0 L747.8 257.0 L745.2 264.0 L744.0 265.3 L718.6 202.0 L717.3 198.0 L714.4 192.0 L713.1 190.0 L711.0 187.8 L707.0 185.6 L703.0 184.7 L701.0 184.5 L695.0 184.7Z",
    ],
  },
  {
    ch: "o",
    box: [820, 184, 953, 314],
    deep: [883.3636363636364, 246.22727272727272],
    out: [
      "M883.0 184.0 L882.0 184.3 L875.0 184.7 L869.0 185.7 L861.0 187.8 L856.0 189.6 L851.0 192.0 L845.0 195.6 L841.0 198.6 L836.0 203.4 L832.9 207.0 L828.8 213.0 L825.7 219.0 L823.7 224.0 L821.7 231.0 L820.7 236.0 L820.0 243.0 L820.0 247.0 L819.7 250.0 L820.7 262.0 L822.6 271.0 L824.6 277.0 L826.8 282.0 L829.7 287.0 L831.7 290.0 L834.9 294.0 L840.0 299.2 L845.0 303.1 L850.0 306.3 L856.0 309.3 L862.0 311.4 L869.0 313.3 L875.0 314.3 L881.0 314.7 L890.0 314.7 L896.0 314.5 L904.0 313.3 L912.0 311.2 L917.0 309.3 L923.0 306.4 L928.0 303.4 L932.0 300.3 L936.6 296.0 L939.3 293.0 L942.3 289.0 L945.3 284.0 L949.5 274.0 L951.3 268.0 L952.3 263.0 L953.3 253.0 L953.3 246.0 L952.3 236.0 L951.3 231.0 L949.3 224.0 L947.3 219.0 L943.5 212.0 L941.4 209.0 L937.4 204.0 L933.0 199.7 L928.0 195.7 L925.0 193.7 L919.0 190.6 L912.0 187.8 L908.0 186.6 L899.0 184.8 L891.0 184.3 L890.0 184.0 L884.0 184.0Z",
      "M880.0 213.7 L875.0 215.5 L870.0 218.5 L865.7 223.0 L862.8 228.0 L860.6 234.0 L859.7 238.0 L859.0 245.0 L859.0 254.0 L859.3 255.0 L859.8 261.0 L860.6 265.0 L861.9 269.0 L863.7 273.0 L865.7 276.0 L867.5 278.0 L871.0 281.2 L876.0 284.0 L880.0 285.3 L885.0 286.0 L888.0 286.0 L894.0 285.1 L899.0 283.2 L902.0 281.3 L904.0 279.6 L907.2 276.0 L910.1 271.0 L911.4 268.0 L912.4 265.0 L913.3 261.0 L914.3 251.0 L914.3 248.0 L913.3 238.0 L911.5 231.0 L910.4 228.0 L909.3 226.0 L906.5 222.0 L902.0 217.8 L898.0 215.5 L896.0 214.6 L893.0 213.8 L889.0 213.3 L881.0 213.6Z",
    ],
    org: [
      "M829.0 213.2 L827.7 215.0 L825.7 219.0 L823.7 224.0 L821.7 231.0 L820.5 238.0 L819.7 249.0 L820.0 252.0 L820.0 256.0 L820.3 257.0 L820.7 262.0 L822.6 271.0 L824.6 277.0 L826.8 282.0 L829.7 287.0 L834.9 294.0 L840.0 299.2 L845.0 303.1 L850.0 306.3 L856.0 309.3 L865.0 312.3 L875.0 314.3 L881.0 314.7 L892.0 314.7 L898.0 314.3 L904.0 313.3 L912.0 311.2 L919.0 308.4 L925.0 305.3 L931.0 301.1 L934.6 298.0 L939.3 293.0 L942.3 289.0 L946.3 282.0 L950.2 272.0 L951.3 268.0 L951.7 265.0 L952.3 263.0 L953.3 253.0 L953.3 247.0 L953.0 246.6 L951.0 245.7 L949.0 245.4 L914.0 235.8 L913.4 236.0 L913.1 237.0 L914.3 248.0 L914.0 255.0 L913.3 261.0 L912.4 265.0 L911.4 268.0 L910.1 271.0 L907.2 276.0 L905.0 278.6 L902.0 281.3 L899.0 283.2 L894.0 285.1 L888.0 286.0 L885.0 286.0 L880.0 285.3 L877.0 284.4 L873.0 282.5 L871.0 281.2 L868.4 279.0 L865.7 276.0 L863.7 273.0 L861.9 269.0 L860.6 265.0 L859.8 261.0 L859.3 255.0 L859.0 254.0 L859.0 245.0 L859.7 238.0 L861.6 231.0 L862.8 228.0 L865.5 223.0 L865.0 222.6 L854.0 219.6 L830.0 213.3Z",
    ],
  },
  {
    ch: "n",
    box: [977, 184, 1099, 314],
    deep: [1002, 216.5],
    out: [
      "M1053.0 184.0 L1046.0 184.7 L1041.0 185.7 L1035.0 187.7 L1031.0 189.6 L1026.0 192.5 L1022.0 195.6 L1018.6 199.0 L1015.0 203.9 L1014.5 203.0 L1014.3 199.0 L1013.2 195.0 L1012.3 193.0 L1010.2 190.0 L1009.0 188.8 L1006.0 186.7 L1004.0 185.8 L1000.0 184.7 L997.0 184.5 L992.0 184.7 L988.0 185.6 L985.0 186.8 L981.0 190.0 L978.8 193.0 L977.9 195.0 L976.8 199.0 L976.5 202.0 L976.5 297.0 L976.7 299.0 L977.6 303.0 L979.0 306.0 L981.3 309.0 L984.0 311.3 L988.0 313.3 L993.0 314.3 L999.0 314.3 L1004.0 313.3 L1008.0 311.5 L1011.0 308.8 L1012.5 307.0 L1013.5 305.0 L1014.3 303.0 L1015.3 298.0 L1015.5 238.0 L1015.7 236.0 L1016.6 232.0 L1018.0 228.7 L1018.7 227.0 L1020.7 224.0 L1025.0 219.6 L1029.0 217.0 L1032.0 215.7 L1035.0 214.9 L1039.0 214.3 L1047.0 214.6 L1050.0 215.5 L1052.0 216.5 L1054.0 217.8 L1056.2 220.0 L1057.5 222.0 L1059.3 226.0 L1060.5 232.0 L1060.7 296.0 L1061.6 302.0 L1062.8 305.0 L1064.7 308.0 L1067.0 310.3 L1070.0 312.2 L1072.0 313.1 L1077.0 314.3 L1084.0 314.3 L1088.0 313.4 L1091.0 312.2 L1094.0 310.2 L1095.2 309.0 L1097.3 306.0 L1098.2 304.0 L1099.3 300.0 L1099.5 298.0 L1099.5 230.0 L1099.3 227.0 L1098.2 219.0 L1096.2 211.0 L1094.3 206.0 L1092.3 202.0 L1090.3 199.0 L1085.0 193.2 L1082.0 190.7 L1077.0 188.0 L1071.0 185.8 L1064.0 184.5 L1058.0 184.0 L1054.0 184.0Z",
    ],
    org: [
      "M977.0 252.7 L976.5 254.0 L976.5 297.0 L976.7 299.0 L977.6 303.0 L979.0 306.0 L981.3 309.0 L984.0 311.3 L988.0 313.3 L993.0 314.3 L999.0 314.3 L1004.0 313.3 L1008.0 311.5 L1010.0 309.8 L1012.5 307.0 L1013.5 305.0 L1014.3 303.0 L1015.3 298.0 L1015.3 264.0 L1015.0 263.3 L1014.0 262.7 L1010.0 261.6 L1008.0 261.3 L977.6 253.0Z",
      "M1061.0 275.7 L1060.7 276.0 L1060.8 297.0 L1061.6 302.0 L1062.8 305.0 L1065.6 309.0 L1068.1 311.0 L1072.0 313.1 L1078.0 314.3 L1084.0 314.3 L1088.0 313.4 L1091.0 312.2 L1094.2 310.0 L1097.3 306.0 L1098.2 304.0 L1099.3 300.0 L1099.4 286.0 L1099.0 285.6 L1064.0 276.3 L1062.0 275.6Z",
    ],
  },
];

const NS = "http://www.w3.org/2000/svg",
  GRAY = "#F5F5F5",
  ORG = "#FFB347",
  INK = "#222222",
  PENCIL = "#d6d6d6";
type Attrs = Record<string, string | number>;
const set = (e: Element, attrs: Attrs) => {
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
};
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs, parent?: Element) => {
  const e = document.createElementNS(NS, tag);
  set(e, attrs);
  parent?.appendChild(e);
  return e;
};

// ---------- matematik ----------
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t: number, start: number, dur: number) => clamp((t - start) / dur);
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const E = {
  outCubic: (p: number) => 1 - (1 - p) ** 3,
  inCubic: (p: number) => p * p * p,
  inOutCubic: (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
  inOutSine: (p: number) => -(Math.cos(Math.PI * p) - 1) / 2,
  outBack: (p: number) => 1 + 2.9 * (p - 1) ** 3 + 1.9 * (p - 1) ** 2,
};
const osc = (tau: number, k = 4.2, w = 12) =>
  tau <= 0 ? 0 : Math.exp(-k * tau) * Math.sin(w * tau); // sönümlü yay
const hx = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, p: number) => {
  const A = hx(a),
    B = hx(b);
  return "rgb(" + A.map((v, i) => Math.round(lerp(v, B[i], p))).join() + ")";
};
const wave = (x0: number, x1: number, y: number, bottom: number, amp: number, ph: number) => {
  let d = "M" + x0 + " " + bottom;
  for (let x = x0; x <= x1 + 8; x += 8)
    d += "L" + x + " " + (y + Math.sin(x * 0.06 + ph) * amp).toFixed(1);
  return d + "L" + (x1 + 8) + " " + bottom + "Z";
};

/** Sitenin açıldığı tema: elle seçim (THEME_SCRIPT'in data-theme'i), yoksa sistem. */
export const resolveDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
};

/** Koyu temada açılış "Fikir 1 · beyaz" (3.75 + 2 sn), açıkta "2c · yay" (3.45 + 2 sn). */
export const introDuration = (dark: boolean) => (dark ? 3.75 : 3.45) + 2;

type Pt = { x: number; y: number };
type Stroke = SVGPathElement & { segs: number[][]; len: number; s0: number };
type Letter = {
  i: number;
  ch: string;
  box: number[];
  cx: number;
  cy: number;
  pose: number[];
  tf: string;
  g: SVGGElement;
  liq: SVGPathElement;
  fill: SVGGElement;
  gray: SVGPathElement;
  org: SVGPathElement;
  ring: SVGCircleElement;
  outs: Stroke[];
  ghosts: Stroke[];
  sk: SVGGElement;
  link?: { from: Letter; a: Pt; b: Pt; path: SVGPathElement };
};

/** Sahneyi svg'nin içine kurar ve oynatır; bitince onDone. Dönen fonksiyon durdurur ve temizler. */
export function playIntro(
  svg: SVGSVGElement,
  dark: boolean,
  onDone: () => void,
  ready: () => boolean = () => true,
) {
  // koyu site: beyaz zemin, siyah eskiz, koyu logo; açık site: siyah zemin, açık logo.
  // PAGE: turuncunun döndüğü renk = sitenin --color-bg'si (demoda yer tutucu sayfanın rengiydi)
  const lt = dark,
    FG = lt ? INK : GRAY,
    BG = lt ? "#ffffff" : "#000000",
    PAGE = lt ? "#000000" : "#f7f8f9";
  svg.style.background = "none"; // ilk boyamadaki CSS zemini sahnenin kendi zeminine devreder
  svg.style.animation = "none"; // emniyet gizlemesi (CSS) iptal: animasyon artık JS'te
  const defs = el("defs", {}, svg);
  const BIG = { x: -1e5, y: -1e5, width: 2e5, height: 2e5 };
  const holes = el("mask", { id: "intro-holes", maskUnits: "userSpaceOnUse", ...BIG }, defs);
  el("rect", { ...BIG, fill: "#fff" }, holes);
  const sweep = el(
    "mask",
    { id: "intro-sweep", maskUnits: "userSpaceOnUse", x: 90, y: 80, width: 1020, height: 350 },
    defs,
  );
  const sweepPath = el("path", { fill: "#fff" }, sweep);
  const pencilF = el(
    "filter",
    { id: "intro-pencil", x: "-10%", y: "-10%", width: "120%", height: "120%" },
    defs,
  );
  el(
    "feTurbulence",
    { type: "fractalNoise", baseFrequency: 0.8, numOctaves: 1, seed: 7, result: "n" },
    pencilF,
  );
  el(
    "feDisplacementMap",
    { in: "SourceGraphic", in2: "n", scale: 2.4, xChannelSelector: "R", yChannelSelector: "G" },
    pencilF,
  );
  const world = el("g", {}, svg);
  const black = el("rect", { ...BIG, fill: BG }, world);
  const pipe = el("g", { fill: "none", "stroke-linecap": "round" }, world);
  const pipeWall = el(
    "path",
    { stroke: FG, "stroke-width": 20, "stroke-opacity": 0.9, pathLength: 1 },
    pipe,
  );
  const pipeIn = el("path", { stroke: BG, "stroke-width": 13, pathLength: 1 }, pipe);
  const pipeLiq = el("path", { stroke: ORG, "stroke-width": 9, pathLength: 1 }, pipe);
  const drops = [0, 1, 2].map(() => el("circle", { fill: ORG, r: 0 }, world));
  const word = el("g", {}, world);

  const stroke = (p: SVGPathElement, d: string): Stroke => {
    const pts = d.match(/[MLZ]|-?[\d.]+/g) ?? [],
      segs: number[][] = [];
    let x = 0,
      y = 0,
      sx = 0,
      sy = 0,
      len = 0;
    for (let k = 0; k < pts.length;) {
      const c = pts[k++];
      if (c === "M") {
        sx = x = +pts[k++];
        sy = y = +pts[k++];
      } else if (c === "L") {
        const nx = +pts[k++],
          ny = +pts[k++],
          dl = Math.hypot(nx - x, ny - y);
        segs.push([x, y, nx, ny, len, (len += dl)]);
        x = nx;
        y = ny;
      } else if (c === "Z") {
        const dl = Math.hypot(sx - x, sy - y);
        if (dl > 0) segs.push([x, y, sx, sy, len, (len += dl)]);
        x = sx;
        y = sy;
      }
    }
    return Object.assign(p, { segs, len, s0: 0 });
  };
  const L: Letter[] = LET.map((l, i) => {
    const d = l.out.join(""),
      cx = (l.box[0] + l.box[2]) / 2,
      cy = (l.box[1] + l.box[3]) / 2;
    const cp = el("clipPath", { id: "intro-cp" + i }, defs);
    el("path", { d, "clip-rule": "evenodd" }, cp);
    el("path", { d, "fill-rule": "evenodd", fill: "#000" }, holes);
    const g = el("g", {}, word);
    const liq = el("path", { fill: ORG }, el("g", { "clip-path": "url(#intro-cp" + i + ")" }, g));
    const fill = el("g", {}, g);
    const gray = el("path", { d, "fill-rule": "evenodd" }, fill);
    const org = el("path", { d: l.org.join(""), "fill-rule": "evenodd" }, fill);
    const ring = el(
      "circle",
      { fill: "none", stroke: "#fff", cx: LET[4].deep[0], cy: LET[4].deep[1] },
      el("g", { "clip-path": "url(#intro-cp" + i + ")" }, g),
    );
    const sk = el("g", {}, g);
    const outs = l.out.map((p) =>
      stroke(
        el(
          "path",
          {
            d: p,
            fill: "none",
            stroke: GRAY,
            "stroke-width": 1.6,
            "stroke-linejoin": "round",
            pathLength: 1,
          },
          sk,
        ),
        p,
      ),
    );
    // kalem versiyonu: her hattın hafif kaymış ikinci bir eskiz kopyası
    const ghosts = l.out.map((p, j) =>
      stroke(
        el(
          "path",
          {
            d: p,
            fill: "none",
            stroke: GRAY,
            "stroke-width": 1,
            pathLength: 1,
            transform:
              "translate(" +
              (j % 2 ? -1.6 : 1.8) +
              " " +
              (j % 2 ? 1.2 : -1.4) +
              ") rotate(" +
              (i % 2 ? 1.1 : -0.9) +
              " " +
              cx +
              " " +
              cy +
              ")",
          },
          sk,
        ),
        p,
      ),
    );
    return {
      i,
      ch: l.ch,
      box: l.box,
      cx,
      cy,
      pose: [0, 0, 0, 1],
      tf: "",
      g,
      liq,
      fill,
      gray,
      org,
      ring,
      outs,
      ghosts,
      sk,
    };
  });
  const ZI = 4,
    Z = L[ZI],
    [ZX, ZY] = LET[ZI].deep; // Z: orta harf, yılanın çıkış noktası ve zoom merkezi
  const EK = (k: number) => 0.2 + (k - 1) * 0.38; // k. komşunun fırça başlangıcı
  const ARC = (k: number) => -(6 + 4.5 * k); // Z'den uzaklık arttıkça başlangıç açısı büyür
  const place = (l: Letter, dx = 0, dy = 0, r = 0, s = 1) => {
    l.pose = [dx, dy, r, s];
    l.g.setAttribute(
      "transform",
      (l.tf =
        "translate(" +
        (l.cx + dx) +
        " " +
        (l.cy + dy) +
        ") rotate(" +
        r +
        ") scale(" +
        s +
        ") translate(" +
        -l.cx +
        " " +
        -l.cy +
        ")"),
    );
  };
  const tp = (l: Letter, p: Pt) => {
    // harfin yerel noktasını dünya koordinatına çevir
    const [dx, dy, r, s] = l.pose,
      a = (r * Math.PI) / 180,
      ca = Math.cos(a),
      sa = Math.sin(a),
      x = (p.x - l.cx) * s,
      y = (p.y - l.cy) * s;
    return { x: l.cx + dx + x * ca - y * sa, y: l.cy + dy + x * sa + y * ca };
  };
  // fırça başlangıç noktaları: her hat, Z tarafındaki komşusuna en yakın noktasından çizilmeye başlar
  const ptAt = (o: Stroke, dist: number): Pt => {
    const segs = o.segs;
    for (let i = 0; i < segs.length; i++) {
      const [x0, y0, x1, y1, d0, d1] = segs[i];
      if (dist <= d1 || i === segs.length - 1) {
        const f = d1 > d0 ? (dist - d0) / (d1 - d0) : 0;
        return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f };
      }
    }
    return { x: 0, y: 0 };
  };
  const nearest = (o: Stroke, q: Pt) => {
    let best = 0,
      bd = Infinity,
      bp = { x: 0, y: 0 };
    for (let j = 0; j < 240; j++) {
      const p = ptAt(o, (o.len * j) / 240),
        d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
      if (d < bd) {
        bd = d;
        best = j;
        bp = p;
      }
    }
    return { s: best / 240, p: bp };
  };
  const mainOf = (l: Letter) => l.outs.reduce((m, o) => (o.len > m.len ? o : m));
  for (const l of L) {
    if (l === Z) continue;
    const prev = L[l.i - Math.sign(l.i - ZI)];
    const a = nearest(mainOf(prev), { x: l.cx, y: l.cy }).p,
      b = nearest(mainOf(l), a);
    l.outs.forEach(
      (o, j) => (l.ghosts[j].s0 = o.s0 = o === mainOf(l) ? b.s : nearest(o, { x: ZX, y: ZY }).s),
    );
    l.link = {
      from: prev,
      a,
      b: b.p,
      path: el("path", { fill: "none", "stroke-width": 2, pathLength: 1 }, word),
    };
  }
  word.appendChild(Z.g); // Z en önde (komşularla çakışınca üstte kalır)

  // kalem versiyonu: tipografik referans çizgileri (yazı çizgileri, harf kutuları, daire/diyagonal kılavuzlar)
  const guides = el("g", { fill: "none", stroke: lt ? "#3a3a3a" : GRAY, "stroke-width": 0.9 });
  word.insertBefore(guides, word.firstChild);
  const GD: { p: SVGPathElement; start: number; l?: Letter; q: number; tf: string }[] = [];
  let gs = 7,
    gTf = "",
    gOp = -1;
  const gr = () => ((gs = (gs * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5) * 1.0;
  const jitterSeg = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 4));
    let s = "";
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      s +=
        "L" + (x0 + (x1 - x0) * f + gr()).toFixed(1) + " " + (y0 + (y1 - y0) * f + gr()).toFixed(1);
    }
    return s;
  };
  const jitterD = (d: string) => {
    const tok = d.match(/[MLHVZ]|-?[\d.]+/g) ?? [];
    let x = 0,
      y = 0,
      sx = 0,
      sy = 0,
      out = "";
    for (let i = 0; i < tok.length;) {
      const c = tok[i++];
      if (c === "M") {
        sx = x = +tok[i++];
        sy = y = +tok[i++];
        out += "M" + (x + gr()).toFixed(1) + " " + (y + gr()).toFixed(1);
      } else if (c === "L") {
        const nx = +tok[i++],
          ny = +tok[i++];
        out += jitterSeg(x, y, nx, ny);
        x = nx;
        y = ny;
      } else if (c === "H") {
        const nx = +tok[i++];
        out += jitterSeg(x, y, nx, y);
        x = nx;
      } else if (c === "V") {
        const ny = +tok[i++];
        out += jitterSeg(x, y, x, ny);
        y = ny;
      } else if (c === "Z") {
        out += jitterSeg(x, y, sx, sy) + "Z";
        x = sx;
        y = sy;
      }
    }
    return out;
  };
  const jitterCirc = (cx: number, cy: number, r: number) => {
    const n = Math.max(24, Math.round((2 * Math.PI * r) / 4));
    let s = "";
    for (let i = 0; i <= n; i++) {
      const a = Math.PI - (i / n) * Math.PI * 2;
      s +=
        (i ? "L" : "M") +
        (cx + Math.cos(a) * r + gr()).toFixed(1) +
        " " +
        (cy + Math.sin(a) * r + gr()).toFixed(1);
    }
    return s + "Z";
  };
  const gl = (d: string, start: number, l?: Letter, raw?: boolean) =>
    GD.push({
      p: el("path", { d: raw ? d : jitterD(d), pathLength: 1 }, guides),
      start,
      l,
      q: -1,
      tf: "",
    });
  for (const y of [132, 185, 312, 360]) {
    gl("M" + ZX + " " + y + "L40 " + y, 0);
    gl("M" + ZX + " " + y + "L1160 " + y, 0);
  }
  for (const l of L) {
    const [x0, y0, x1, y1] = l.box,
      m = 8,
      mx = (x0 + x1) / 2,
      st = l === Z ? 0 : EK(Math.abs(l.i - ZI)) - 0.1;
    gl(
      "M" + (x0 - m) + " " + (y0 - m) + "H" + (x1 + m) + "V" + (y1 + m) + "H" + (x0 - m) + "Z",
      st,
      l,
    );
    if (l.ch === "o") gl(jitterCirc(l.cx, l.cy, 72), st, l, true);
    else if (l.ch === "D") gl(jitterCirc(178, 222, 96), st, l, true);
    else
      gl(
        (
          {
            v:
              "M" +
              (x0 - 12) +
              " " +
              (y0 - 28) +
              "L" +
              mx +
              " " +
              y1 +
              "L" +
              (x1 + 12) +
              " " +
              (y0 - 28),
            y:
              "M" +
              (x0 - 10) +
              " " +
              (y0 - 28) +
              "L" +
              (mx - 4) +
              " " +
              (y1 - 40) +
              "M" +
              (x1 + 12) +
              " " +
              (y0 - 28) +
              "L" +
              (x0 + 22) +
              " " +
              (y1 + 12),
            z: "M" + (x1 + 18) + " " + (y0 - 18) + "L" + (x0 - 18) + " " + (y1 + 18),
            n:
              "M" +
              (x0 + 18) +
              " " +
              (y0 - 28) +
              "V" +
              (y1 + 22) +
              "M" +
              (x1 - 18) +
              " " +
              (y0 + 20) +
              "V" +
              (y1 + 22),
            i: "M" + mx + " " + (y0 - 28) + "V" + (y1 + 22),
            ı: "M" + mx + " " + (y0 - 28) + "V" + (y1 + 22),
          } as Record<string, string>
        )[l.ch],
        st,
        l,
      );
  }
  // önce kılavuz çizilir, harf çizimi gelince silinir; harf kılavuzları kendi harfiyle birlikte hareket eder
  function sketchGuides(t: number, W: number) {
    const op = 0.32 * (1 - seg(t, 1.6, 0.5));
    if (op <= 0) return;
    guides.style.display = "";
    const rot = "rotate(" + W + " " + ZX + " " + ZY + ")";
    if (gTf !== "") guides.setAttribute("transform", (gTf = ""));
    if (gOp !== op) guides.style.opacity = String((gOp = op));
    for (const g of GD) {
      const q = E.inOutSine(seg(t, g.start, 0.35));
      if (g.q !== q) {
        g.q = q;
        if (q <= 0) g.p.setAttribute("stroke-opacity", "0");
        else set(g.p, { "stroke-dasharray": q >= 1 ? "none" : q + " 2", "stroke-opacity": 1 });
      }
      if (q <= 0) continue;
      const tf = g.l ? g.l.tf : rot;
      if (g.tf !== tf) g.p.setAttribute("transform", (g.tf = tf));
    }
  }

  // boru: sol alt köşeden D'nin soluna
  const P3 = { x: 98, y: 288 };
  function layout() {
    const m = svg.getScreenCTM();
    if (!m) return;
    const P0 = new DOMPoint(-40, innerHeight + 40).matrixTransform(m.inverse());
    const d =
      "M" +
      P0.x +
      " " +
      P0.y +
      " C" +
      lerp(P0.x, P3.x, 0.3) +
      " " +
      lerp(P0.y, P3.y, 0.75) +
      " " +
      (P3.x - 90) +
      " " +
      (P3.y + 4) +
      " " +
      P3.x +
      " " +
      P3.y;
    [pipeWall, pipeIn, pipeLiq].forEach((p) => p.setAttribute("d", d));
  }

  function reset() {
    world.removeAttribute("transform");
    black.removeAttribute("mask");
    L.forEach((l) => l.link?.path.setAttribute("stroke-opacity", "0"));
    svg.style.opacity = "1";
    pipe.style.display = "none";
    guides.style.display = "none";
    drops.forEach((c) => c.setAttribute("r", "0"));
    for (const l of L) {
      place(l);
      l.liq.setAttribute("d", "");
      l.fill.removeAttribute("mask");
      l.fill.style.opacity = "1";
      set(l.gray, { fill: FG, "fill-opacity": 1 });
      set(l.org, { fill: ORG, "fill-opacity": 1 });
      set(l.ring, { r: 0, "stroke-opacity": 0, stroke: lt ? "#000" : "#fff" });
      l.outs.forEach((o) =>
        set(o, { "stroke-opacity": 0, stroke: FG, "stroke-width": 1.6, "stroke-linecap": "butt" }),
      );
      l.ghosts.forEach((o) => o.setAttribute("stroke-opacity", "0"));
      l.sk.removeAttribute("filter");
    }
  }

  // Fikir 1 — boru ile sıvı dolum, bağlantı kopar, kelime sekip yerine döner
  const TB = 2.85; // bağlantının koptuğu an
  const DROP_VX = [-60, -110, -30],
    DROP_VY = [-120, -60, -170];
  const LIQ_FULL = L.map((l) => {
    const [x0, y0, x1, y1] = l.box;
    return (
      "M" + (x0 - 12) + " " + (y0 - 16) + "H" + (x1 + 12) + "V" + (y1 + 24) + "H" + (x0 - 12) + "Z"
    );
  });
  function intro1(t: number) {
    const draw = E.outCubic(seg(t, 0, 0.8)),
      outOp = 0.4 * (1 - seg(t, 3.05, 0.4));
    const sy = lerp(90, 420, E.inOutCubic(seg(t, 2.65, 0.55)));
    let needSweep = false;
    for (const l of L) {
      if (outOp > 0) {
        if (draw >= 1)
          l.outs.forEach((o) => set(o, { "stroke-opacity": outOp, "stroke-dasharray": "none" }));
        else
          l.outs.forEach((o) =>
            set(o, {
              "stroke-opacity": outOp,
              "stroke-dasharray": "1 1",
              "stroke-dashoffset": 1 - draw,
            }),
          );
      }
      const [x0, y0, x1, y1] = l.box;
      if (t < 3.4) {
        const f = seg(t, 1.1 + l.i * 0.13, 0.75);
        if (f > 0) {
          const y = lerp(y1 + 6, y0 - 16, E.inOutSine(f)),
            amp = 1.5 + 5 * (1 - f);
          l.liq.setAttribute(
            "d",
            y + amp <= y0 ? LIQ_FULL[l.i] : wave(x0 - 12, x1 + 12, y, y1 + 24, amp, t * 9 + l.i),
          );
        }
      }
      // sarsıntı: kopma anında kelime geri teper, sönümlü yayla oturur
      if (t > TB) {
        const o = osc(t - TB - l.i * 0.035);
        if (o !== 0) place(l, 20 * o, -((l.cx - 600) / 600) * 18 * o - 7 * o, -4 * o, 1 + 0.03 * o);
      }
      if (sy + 10 <= y0) l.fill.style.opacity = "0";
      else if (sy - 10 < y1) {
        l.fill.setAttribute("mask", "url(#intro-sweep)");
        needSweep = true;
      }
    }
    // slurp: Divizyon renkleri yukarıdan dalgalı bir yüzle iner
    if (needSweep) {
      let d = "M90 70L90 " + sy;
      for (let x = 90; x <= 1110; x += 10)
        d += "L" + x + " " + (sy + Math.sin(x * 0.045 - t * 14) * 10).toFixed(1);
      sweepPath.setAttribute("d", d + "L1110 70Z");
    }
    // boru: çizilir, sıvı akar, kuyruk kelimeye boşalır, kopunca boru geri çekilir
    const g =
      t > TB ? 0.12 * E.outBack(seg(t, TB, 0.25)) + 0.88 * E.inCubic(seg(t, TB + 0.15, 0.55)) : 0;
    const wallEnd = Math.min(E.outCubic(seg(t, 0.1, 0.7)), 1 - g);
    if (wallEnd >= 0.001) {
      pipe.style.display = "";
      const da = wallEnd + " 2";
      set(pipeWall, { "stroke-opacity": 0.9, "stroke-dasharray": da, "stroke-dashoffset": 0 });
      set(pipeIn, { "stroke-opacity": 1, "stroke-dasharray": da, "stroke-dashoffset": 0 });
      const la = E.inOutSine(seg(t, 2.15, 0.7)),
        lb = Math.min(E.inOutSine(seg(t, 0.5, 0.6)), wallEnd);
      if (lb - la < 0.001) pipeLiq.setAttribute("stroke-opacity", "0");
      else
        set(pipeLiq, {
          "stroke-opacity": 1,
          "stroke-dasharray": lb - la + " 2",
          "stroke-dashoffset": -la,
        });
    }
    if (t > TB && t < TB + 0.78) {
      for (let k = 0; k < 3; k++) {
        const tau = t - TB - k * 0.04;
        if (tau <= 0 || tau > 0.7) continue;
        set(drops[k], {
          cx: P3.x + DROP_VX[k] * tau,
          cy: P3.y + DROP_VY[k] * tau + 600 * tau * tau,
          r: 5.5 * (1 - tau / 0.7),
        });
      }
    }
  }

  // 2c · yay — Z'den çıkan kalem hattı komşu harfe geçer, her harfi içinden dışarı çizer; harfler Z'den
  // uzaklaştıkça daha çok dönmüş başlar ve kendi kavislerinde sırayla oturur. Z oturunca şok dalgası.
  const TS = 2.55,
    ZSPD = 1.5; // Z yerine oturur · Z'nin oturma hızı (demodaki varsayılan)
  function intro2(t: number) {
    const outOp = 0.85 * (1 - seg(t, 2.3, 0.35));
    const ghOp = 0.4 * (1 - seg(t, 2.0, 0.4));
    const fillOp = E.inOutSine(seg(t, 1.85, 0.6));
    for (const l of L) {
      if (l === Z) continue;
      const k = Math.abs(l.i - ZI),
        e = EK(k); // bir harf bitmeden dıştaki başlamaz
      const g = E.inOutSine(seg(t, e + 0.1, 0.28)); // fırça hattı açılır (içeriden dışarı)
      const rx = l.cx - ZX,
        ry = l.cy - ZY;
      // yay: Z etrafında kendi kavisinde döner; yolun ortasında hafifçe dışa açılır (kemer)
      const p = E.inOutCubic(seg(t, 1.55 + (k - 1) * 0.08, 0.75));
      if (p < 1) {
        const Wk = ARC(k),
          a = (Wk * (1 - p) * Math.PI) / 180,
          ca = Math.cos(a),
          sa = Math.sin(a),
          rad = 1 + 0.1 * Math.sin(Math.PI * p);
        place(
          l,
          ZX + (rx * ca - ry * sa) * rad - l.cx,
          ZY + (rx * sa + ry * ca) * rad - l.cy,
          Wk * 1.3 * (1 - p),
          1,
        );
      }
      // tek, kesintisiz hat: fırçanın vardığı noktadan iki yöne açılır, uzak tarafta kapanır
      const showOut = g > 0 && outOp > 0;
      if (showOut) {
        const full = g >= 1,
          da = full ? "none" : g + " " + (1.0001 - g),
          half = g / 2;
        for (const op of l.outs)
          set(op, {
            "stroke-dasharray": da,
            "stroke-dashoffset": full ? 0 : half - op.s0,
            "stroke-width": 1.3,
            stroke: PENCIL,
            "stroke-opacity": outOp,
          });
      }
      // kalem: pürüzlü hat + biraz geriden gelen ikinci eskiz çizgisi
      const g2 = ghOp > 0 ? E.inOutSine(seg(t, e + 0.16, 0.3)) : 0,
        showGh = g2 > 0;
      if (showGh) {
        const full2 = g2 >= 1,
          da2 = full2 ? "none" : g2 + " " + (1.0001 - g2),
          half2 = g2 / 2;
        for (const op of l.ghosts)
          set(op, {
            "stroke-dasharray": da2,
            "stroke-dashoffset": full2 ? 0 : half2 - op.s0,
            stroke: PENCIL,
            "stroke-opacity": ghOp,
          });
      }
      if (showOut || showGh) l.sk.setAttribute("filter", "url(#intro-pencil)");
      if (fillOp < 1) l.fill.style.opacity = String(fillOp);
    }
    sketchGuides(t, ARC(2) * (1 - E.inOutCubic(seg(t, 1.63, 0.75))));
    // Z: turuncu, büyük -> şarj aleti gibi "tık" diye oturur, asıl rengine döner
    const s =
      t < TS ? 1.45 * E.outBack(seg(t, 0, 0.5)) : 1.45 - 0.45 * E.outBack(seg(t, TS, 0.28 / ZSPD));
    const rot = -24 * (1 - E.inOutCubic(seg(t, 1.55, TS - 1.55))); // harflerle birlikte yavaşça düzelir
    if (rot !== 0 || s !== 1) place(Z, 0, 0, rot, s);
    const zp = seg(t, TS, 0.3 / ZSPD);
    if (zp < 1) Z.gray.setAttribute("fill", mix(ORG, FG, zp));
    // fırça: bir önceki harften bu harfe kesintisiz geçen hat (baş önde, kuyruk arkadan)
    for (const l of L) {
      if (!l.link) continue;
      const e = EK(Math.abs(l.i - ZI));
      if (t <= e || t >= e + 0.26) continue;
      const h = E.inOutSine(seg(t, e, 0.12)),
        tl = E.inOutSine(seg(t, e + 0.08, 0.16));
      if (h - tl <= 0) continue;
      const c = l.link,
        A = tp(c.from, c.a),
        B = tp(l, c.b);
      const nx = -(B.y - A.y) * 0.25,
        ny = (B.x - A.x) * 0.25; // yılan gibi kavis
      set(c.path, {
        d:
          "M" +
          A.x +
          " " +
          A.y +
          " Q" +
          ((A.x + B.x) / 2 + nx) +
          " " +
          ((A.y + B.y) / 2 + ny) +
          " " +
          B.x +
          " " +
          B.y,
        stroke: PENCIL,
        "stroke-width": 1.3,
        "stroke-opacity": 1,
        "stroke-dasharray": h - tl + " 2",
        "stroke-dashoffset": -tl,
      });
    }
    shock(TS + 0.02);
  }

  // şok dalgası: Z yerine çakıldığında diğer harfleri Z'den dışarı iter, sonra yumuşakça geri döner.
  // Gerçek zamanı (NOW) kullanır; intro süresi bitince donmaz.
  let NOW = 0;
  function shock(tr: number) {
    if (NOW <= tr) return;
    for (const l of L) {
      if (l === Z) continue;
      const k = Math.abs(l.i - ZI),
        tau = NOW - tr - (k - 1) * 0.04;
      if (tau <= 0 || tau >= 0.55) continue;
      const push = tau < 0.1 ? E.outCubic(tau / 0.1) : 1 - E.inOutSine((tau - 0.1) / 0.45);
      const [dx, dy, r, s] = l.pose;
      place(l, dx + ((Math.sign(l.i - ZI) * 13) / (1 + 0.35 * (k - 1))) * push, dy, r, s);
    }
    if (NOW < tr + 0.5) {
      const rp = E.outCubic((NOW - tr) / 0.5);
      if (rp > 0 && rp < 1)
        for (const l of L)
          set(l.ring, {
            r: 600 * rp,
            "stroke-width": 1 + 8 * (1 - rp),
            "stroke-opacity": 0.22 * (1 - rp),
          });
    }
  }

  // ortak bitiş: harf boşlukları alttaki sayfaya açılır, turuncu sayfa rengine döner, logo ekrana yaklaşır
  function mainSwitch(ts: number) {
    black.setAttribute("mask", "url(#intro-holes)");
    L.forEach((l) => l.fill.removeAttribute("mask"));
    const gp = E.inOutSine(seg(ts, 0, 0.55)),
      oc = E.inOutSine(seg(ts, 0.25, 0.6));
    for (const l of L) {
      l.gray.setAttribute("fill-opacity", String(1 - gp));
      set(l.org, { fill: mix(ORG, PAGE, oc), "fill-opacity": 1 - seg(ts, 0.85, 0.15) });
    }
    const s = Math.pow(160, E.inCubic(seg(ts, 0.6, 1.3)));
    world.setAttribute(
      "transform",
      "translate(" + ZX + " " + ZY + ") scale(" + s + ") translate(" + -ZX + " " + -ZY + ")",
    );
    svg.style.opacity = String(1 - seg(ts, 1.8, 0.15));
  }

  const I = dark ? 3.75 : 3.45,
    total = introDuration(dark);
  let raf = 0,
    last = -1,
    clock = 0,
    released = false;
  const frame = (now: number) => {
    // Animasyon saati duvar saatine değil kare başına en çok 50 ms ilerler: sahne bir an donarsa
    // animasyon ileri atlamaz, kaldığı yerden devam eder.
    if (last < 0) last = now;
    clock += Math.min(now - last, 50) / 1000;
    last = now;
    // Sahneye giriş (zoom) öncesi bekleme: açılış hemen oynar; site hazır değilse tablo I anında durur,
    // hazır olunca kaldığı yerden sitenin içine girer.
    if (!released && clock >= I) {
      if (ready()) released = true;
      else clock = I;
    }
    const t = Math.min(total, clock);
    NOW = t;
    reset();
    if (dark) intro1(Math.min(t, I));
    else intro2(Math.min(t, I));
    if (t >= I) mainSwitch(t - I);
    if (t >= total) onDone();
    else raf = requestAnimationFrame(frame);
  };
  layout();
  addEventListener("resize", layout);
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", layout);
    svg.replaceChildren();
  };
}
