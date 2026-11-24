import { describe, expect, it } from "vitest";

import { videoSourceOf } from "./course";

describe("videoSourceOf", () => {
  it("knows an uploaded file by its path", () => {
    expect(videoSourceOf("/api/v1/files/01abc")).toEqual({
      kind: "UPLOAD",
      url: "/api/v1/files/01abc",
    });
  });

  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=42",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
  ])("reads %s as one YouTube video, in one shape", (url) => {
    expect(videoSourceOf(url)).toEqual({
      kind: "YOUTUBE",
      id: "dQw4w9WgXcQ",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
  });

  it("does not take a YouTube channel or playlist for a video", () => {
    expect(videoSourceOf("https://www.youtube.com/@somechannel")).toBeNull();
    expect(videoSourceOf("https://www.youtube.com/playlist?list=PL123")).toBeNull();
  });

  it("reads Vimeo, keeping the hash an unlisted video needs", () => {
    expect(videoSourceOf("https://vimeo.com/76979871")).toEqual({
      kind: "VIMEO",
      id: "76979871",
      url: "https://vimeo.com/76979871",
    });
    expect(videoSourceOf("https://vimeo.com/76979871/8272103f6e")).toMatchObject({
      url: "https://vimeo.com/76979871/8272103f6e",
    });
    expect(
      videoSourceOf("https://player.vimeo.com/video/76979871?h=8272103f6e&badge=0"),
    ).toMatchObject({ url: "https://vimeo.com/76979871/8272103f6e" });
  });

  it("reads streams and files by their extension, ignoring the query", () => {
    expect(videoSourceOf("https://stream.example.com/a/index.m3u8?token=x")?.kind).toBe(
      "HLS",
    );
    expect(videoSourceOf("https://cdn.example.com/intro.MP4")?.kind).toBe("FILE");
    expect(videoSourceOf("https://cdn.example.com/intro.webm#t=10")?.kind).toBe("FILE");
  });

  it("refuses what it cannot play", () => {
    expect(videoSourceOf("https://drive.google.com/file/d/abc/view")).toBeNull();
    expect(videoSourceOf("https://example.com/page")).toBeNull();
    expect(videoSourceOf("not a link")).toBeNull();
    expect(videoSourceOf("")).toBeNull();
  });
});
