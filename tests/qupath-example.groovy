// Run with the QuPath CLI, the matching scout image and the two plan files.
import qupath.lib.io.PathIO

def server = getCurrentServer()
assert server.getWidth() == 9407 && server.getHeight() == 9071
def objects = PathIO.readObjects(new File(args[0]))
addObjects(objects)
def expected = new File(args[1]).readLines().drop(1)
assert getAnnotationObjects().size() == expected.size()
expected.eachWithIndex { row, i ->
    def fields = row.split(',')
    def object = objects.find { it.getName() == "Field ${i+1}" }
    assert object.isAnnotation() && object.getPathClass().toString() == 'Planned field'
    def roi = object.getROI()
    assert roi.getBoundsX() == fields[3].toDouble() && roi.getBoundsY() == fields[4].toDouble()
    assert roi.getBoundsX()+roi.getBoundsWidth() == fields[5].toDouble()
    assert roi.getBoundsY()+roi.getBoundsHeight() == fields[6].toDouble()
    assert roi.getArea() == 512*512
}
println "Verified ${objects.size()} QuPath annotations and their bounds on the B006 scout image."
