import type { Point, Ring } from './types'

/** Trace the exposed boundaries of filled pixels clockwise in screen space.
 * At a diagonal contact, turn right into the same dark cell; the corner cut
 * then separates the solids. Interior edges are never emitted. */
export function traceGrid(data: ArrayLike<number>, width: number, height: number, cut = .075): Ring[] {
  const stride = width + 1
  const edges = new Uint8Array(stride * (height + 1))
  const step = [1, stride, -1, -stride]
  for (let y = 0; y < height; ++y) {
    for (let x = 0; x < width; ++x) {
      const k = x + y * width
      if (!data[k]) continue
      const p = x + y * stride
      if (!y || !data[k-width]) edges[p] |= 1
      if (x === width-1 || !data[k+1]) edges[p+1] |= 2
      if (y === height-1 || !data[k+width]) edges[p+1+stride] |= 4
      if (!x || !data[k-1]) edges[p+stride] |= 8
    }
  }
  const rings: Ring[] = []
  const dx = [1,0,-1,0], dy = [0,1,0,-1]
  for (let start=0; start<edges.length; start++) {
    while (edges[start]) {
      const first = 31 - Math.clz32(edges[start] & -edges[start])
      let p=start, d=first
      const ring: Ring = []
      do {
        edges[p] &= ~(1<<d)
        p += step[d]
        const choices = edges[p] | (p === start ? 1 << first : 0)
        if (!choices) throw new Error('Boundary is open')
        const next = (choices & (1<<((d+1)%4))) ? (d+1)%4 : (choices & (1<<d)) ? d : (d+3)%4
        if (next !== d) {
          const x=p%stride, y=Math.floor(p/stride)
          if (cut > 0) {
            ring.push([x-dx[d]*cut,y-dy[d]*cut], [x+dx[next]*cut,y+dy[next]*cut])
          } else {
            ring.push([x,y])
          }
        }
        d = next
      } while (p !== start || d !== first)
      rings.push(ring)
    }
  }
  return rings
}

export function signedArea(ring: Ring) {
  let area = 0
  for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
    area += ring[j][0]*ring[i][1] - ring[i][0]*ring[j][1]
  }
  return area / 2
}

export function mapRings(rings: Ring[], x: number, y: number, scale: number): Ring[] {
  return rings.map(ring => ring.map(([u,v]):Point => [x + u*scale, y + v*scale]))
}

/** Circular fillets at the corners of a convex polygon. */
export function rounded(poly: Ring, radii: number[]): Ring {
  const result: Ring = []
  for (let i=0; i<poly.length; ++i) {
    const [x,y] = poly[i]
    const unit = ([a,b]:Point) => {
      const length = Math.hypot(a-x,b-y)
      return [(a-x)/length,(b-y)/length,length]
    }
    const p = unit(poly[(i+poly.length-1)%poly.length]), q = unit(poly[(i+1)%poly.length])
    const half = Math.acos(Math.max(-1,Math.min(1,p[0]*q[0]+p[1]*q[1])))/2
    const tangent = Math.min(radii[i]/Math.tan(half),p[2]*.49,q[2]*.49)
    const radius = tangent*Math.tan(half)
    const cx = x+(p[0]+q[0])*tangent/(2*Math.cos(half)**2)
    const cy = y+(p[1]+q[1])*tangent/(2*Math.cos(half)**2)
    const start = Math.atan2(y+p[1]*tangent-cy,x+p[0]*tangent-cx)
    const span = Math.PI-2*half
    const n = Math.ceil(span*8)
    for (let k=0; k<=n; ++k) {
      const angle = start+span*k/n
      result.push([cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius])
    }
  }
  return result
}

export function circle(x:number, y:number, radius:number, segments:number, end=2*Math.PI): Ring {
  return Array.from({length:segments+(end===2*Math.PI?0:1)},(_,i) => {
    const a = Math.PI + end*i/segments
    return [x+Math.cos(a)*radius, y+Math.sin(a)*radius]
  })
}
