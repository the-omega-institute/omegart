// Codes are permanent within a structure. Only array order determines the walk.
export const works = [
  {
    code: 'HOPF-000001',
    id: 'hopf',
    title: ['相生', 'Entwined'],
    name: ['Hopf 纤维丛', 'Hopf fibration'],
    description: [
      '从朱红与银白的丝束里各挑一根。沿着它们走一圈，会发现两根丝各自成圆，彼此恰好相扣一次。',
      'Pick one scarlet thread and one silver thread. Trace them all the way around and you’ll find two circles linked exactly once.'
    ]
  },
  {
    code: 'SPHERICAL-000001',
    id: 'arc-cell',
    title: ['穹隅', 'Corner of the Sky'],
    name: ['球面三角胞腔', 'Spherical triangular cell'],
    description: [
      '二十面体的直棱间藏着一角穹顶。三道圆弧围出的三角形，竟有三个直角。',
      'A sliver of dome nestles among the straight edges of an icosahedron. Three arcs enclose a triangle with three right angles.'
    ]
  },
  {
    code: 'KLEIN-000001',
    id: 'klein',
    title: ['回身', 'About Face'],
    name: ['克莱因瓶的八字浸入', 'Figure-eight Klein bottle'],
    description: [
      '想象把一个横卧的八字沿圆环送回原处。它在途中转了半圈，两瓣恰好交换了位置。',
      'Imagine carrying a figure eight around a ring. A half turn along the way brings it home with its two lobes exchanged.'
    ]
  },
  {
    code: 'GOLDEN-000001',
    id: 'golden-breath',
    title: ['凝息', 'Held Breath'],
    name: ['黄金谐波球与格雷码立方体', 'Golden harmonics and Gray code cube'],
    description: [
      '立方体里凝住了一次呼吸。两道振动的频率之比等于黄金分割比，球面的起伏留下了它们相遇的一刻。',
      'The cube holds a single breath. Two waves whose frequencies are in the golden ratio leave a momentary imprint on the sphere.'
    ]
  },
  {
    code: 'PASCAL-000001',
    id: 'pascal-sail',
    title: ['漏风', 'Wind Through Lace'],
    name: ['杨辉三角的奇偶性', 'Parity in Pascal’s triangle'],
    description: [
      '把杨辉三角的前十六行织成一面帆。奇数处绣一片三角，偶数处留空。看帆心那道倒三角形的空隙，它在三个角上又小了一半。',
      'The first sixteen rows of Pascal’s triangle fill a sail. Each odd number gets a stitch of triangular lace. Even numbers let the wind through. Look for a half-size echo of the central opening in each corner.'
    ]
  },
  {
    code: 'FIBONACCI-000001',
    id: 'fibonacci-bloom',
    title: ['叠芳', 'Petal by Petal'],
    name: ['斐波那契数列', 'Fibonacci sequence'],
    description: [
      '从花心往外数，最里面一圈有三瓣，下一圈有五瓣。把这两圈的花瓣合起来，恰好够排满最外面一圈。',
      'Count outwards from the heart of the flower. Three petals open inside a ring of five. Together they would fill the outer ring of eight.'
    ]
  },
  {
    code: 'CHEBYSHEV-000001',
    id: 'chebyshev-weave',
    title: ['错综', 'Over and Under'],
    name: ['切比雪夫空间曲线', 'Chebyshev space curve'],
    description: [
      '正面看，丝带在三处交叉。稍稍转动，就能看见每处都有一段从另一段背后穿过。三、四、五次切比雪夫多项式分别牵动丝带的左右、上下和前后。',
      'Seen head-on, the ribbon crosses itself three times. Turn it a little to see the gap at each crossing. Chebyshev polynomials of degrees three, four and five carry it from side to side, up and down, and back and forth.'
    ]
  },
  {
    code: 'BLOCH-000001',
    id: 'direction',
    title: ['遥望', 'Across the Dial'],
    name: ['布洛赫球对跖点', 'Bloch sphere antipodes'],
    description: [
      '从红色的一极穿过球心，便抵达冰蓝色的另一极。沿任意一条经线走，绕过半个球面也能到达同一个终点。',
      'A diameter runs from the red pole through the centre to the blue pole. Every meridian takes half a turn to cover the same journey.'
    ]
  },
  {
    code: 'ICOSA-000001',
    id: 'research',
    title: ['结晶', 'Facets'],
    name: ['正二十面体', 'Regular icosahedron'],
    description: [
      '任挑一个顶点，五枚正三角形就在那里聚拢。换到其余十一个顶点，每一处都有同样的五瓣花。',
      'Five equilateral triangles gather at a single vertex. The same five petals open at each of the other eleven corners.'
    ]
  },
  {
    code: 'TAYLOR-000001',
    id: 'books',
    title: ['渐近', 'Page by Page'],
    name: ['指数函数的泰勒多项式', 'Taylor polynomials of the exponential'],
    description: [
      '第一页只有一条水平线。往后每页添上一项，五页纸就把指数曲线在零点附近的弧度一点点写了出来。',
      'The first page carries a horizontal line. Each page adds one term, and over five pages the bend of the exponential curve emerges near zero.'
    ]
  },
  {
    code: 'GRAY-000001',
    id: 'studio',
    title: ['一笔', 'One Stroke'],
    name: ['Cl(3,0) 格雷码回路', 'Gray code cycle in Cl(3,0)'],
    description: [
      '给立方体的八个角各配一个三位二进制数。每步只改一位，就能一笔走遍八角，最后回到起点。',
      'Give each corner of the cube a three-bit address. Change one bit at each step and a single stroke can visit all eight corners and return home.'
    ]
  },
  {
    code: 'HOPF-000002',
    id: 'form-hopf',
    title: ['重澜', 'Nested Tides'],
    name: ['嵌套环面上的 Hopf 纤维', 'Hopf fibres on nested tori'],
    description: [
      '三层环面里，纤维一边绕过环身，一边穿过环孔。每往外一层，起笔的角度就错开一点。',
      'On three nested tori, each fibre winds around the tube and through the central hole. Each layer begins at a slightly different angle.'
    ]
  },
  {
    code: 'CAPS-000001',
    id: 'outreach',
    title: ['交眸', 'Shared Gaze'],
    name: ['球冠交集', 'Intersection of spherical caps'],
    description: [
      '两顶球冠朝向不同的方向，轴线相隔六十八度。它们在球面上共有的那一小片，恰似一只睁开的眼睛。',
      'The axes of two spherical caps tilt sixty-eight degrees apart. The patch they share on the sphere takes the shape of an open eye.'
    ]
  },
  {
    code: 'TRIDISK-000001',
    id: 'publication',
    title: ['折痕', 'Crease'],
    name: ['圆盘的三角剖分', 'Triangulated disc'],
    description: [
      '沿每片三角形的边界同向描一圈。相邻两片在共边上留下相反的笔迹，彼此抵消后，只剩整张折页的轮廓。',
      'Trace every triangle in the same winding direction. On each shared edge the strokes run opposite ways and cancel, leaving the outline of the folded page.'
    ]
  },
  {
    code: 'GOLDEN-000002',
    id: 'review',
    title: ['潮汐', 'Tides'],
    name: ['黄金双频曲面', 'Golden-ratio harmonics'],
    description: [
      '两道潮汐以黄金比例错开节拍。十六个时刻叠在同一颗球上，像一张留住了潮痕的长曝光照片。',
      'Two tides beat at frequencies in the golden ratio. Sixteen moments overlap on one sphere, like tide marks caught in a long exposure.'
    ]
  },
  {
    code: 'MOBIUS-000001',
    id: 'form-mobius',
    title: ['独岸', 'One Shore'],
    name: ['莫比乌斯带', 'Möbius strip'],
    description: [
      '纸带拧过三个半圈，再将两端接合。沿着边缘走一趟，两岸原来连成了同一条岸。',
      'Give a ribbon three half-twists and join the ends. Follow its edge and both shores turn out to be one.'
    ]
  },
  {
    code: 'PROJECTIVE-000001',
    id: 'form-plane',
    title: ['初绽', 'Unfolding'],
    name: ['实射影平面', 'Real projective plane'],
    description: [
      '从罗马曲面向博伊曲面形变，三瓣褶皱渐渐舒展。这件演绎将形变参数定在 0.87，留住花瓣将开未开的瞬间。',
      'Three folds open as the Roman surface deforms towards Boy’s surface. This study holds the deformation parameter at 0.87, just short of full bloom.'
    ]
  },
  {
    code: 'KLEIN-000002',
    id: 'form-klein',
    title: ['合缝', 'Joined'],
    name: ['双莫比乌斯带拼合的克莱因瓶', 'Klein bottle from two Möbius strips'],
    description: [
      '这件演绎用两种颜色标出两条莫比乌斯带。它们各自唯一的边沿同一个圆缝合，合成的曲面再也找不到边。',
      'Two colours pick out two Möbius strips in this study. Their single edges meet along one circle, leaving a surface with no boundary.'
    ]
  },
  {
    code: 'HOPF-000003',
    id: 'verification',
    title: ['三巡', 'Three Orbits'],
    name: ['Hopf 纤维的立体投影', 'Stereographic projection of Hopf fibres'],
    description: [
      '在球面同一纬度上，沿经度每隔三分之一圈取一点。每一点都牵出一整圈纤维，三条环带在空间里交错而过。',
      'Take three equally spaced points on a circle of latitude. Each draws out a whole loop, weaving three bands through space.'
    ]
  }
]
