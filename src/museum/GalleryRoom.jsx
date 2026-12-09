export default function GalleryRoom({ room, webglAvailable }) {
  return (
    <div className="museum-room-hud" aria-hidden="true">
      <span className="museum-room-status">
        <i />
        {webglAvailable ? "VIRTUAL GALLERY" : "STATIC GALLERY"}
      </span>
      <div className="museum-room-label">
        <strong>{room.label}</strong>
        <span>{room.name}</span>
      </div>
    </div>
  );
}
