type Props = {
  onBack: () => void;
};

export function UploadScreen({ onBack }: Props) {
  return (
    <section className="upload" aria-labelledby="upload-heading">
      <p className="kicker">Coming soon</p>
      <h1 id="upload-heading">Upload a song</h1>
      <p>
        Later, Amplifix will take an MP3, separate it into voice parts, and build a note lane from your line. That
        does not work in this prototype. Nothing here reads a file.
      </p>
      <div className="soon" role="group" aria-disabled="true" aria-labelledby="soon-title">
        <p id="soon-title" className="song-title">
          MP3 upload
        </p>
        <p>Coming soon. Source separation into parts is not available.</p>
        <button type="button" className="primary" disabled>
          Choose an MP3 — coming soon
        </button>
      </div>
      <h2>What a later version would do</h2>
      <ul>
        <li>Read a recording you already have the rights to use.</li>
        <li>Split the mix into soprano, alto, tenor, and bass.</li>
        <li>Turn your part into notes you can practice against.</li>
      </ul>
      <button type="button" className="ghost" onClick={onBack}>
        Back to exercises
      </button>
    </section>
  );
}
