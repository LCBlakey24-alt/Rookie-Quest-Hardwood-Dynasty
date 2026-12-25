export function lineupGeometry(teamId:string){
 const north=teamId.startsWith('nabl-'),ft=.3048;
 return north?{north,width:94*ft,height:50*ft,hoop:5.25*ft,arc:23.75*ft,corner:3*ft,lane:16*ft,free:19*ft,restricted:4*ft,radius:6*ft}
 :{north,width:28,height:15,hoop:1.575,arc:6.75,corner:.9,lane:4.9,free:5.8,restricted:1.25,radius:1.8};
}
